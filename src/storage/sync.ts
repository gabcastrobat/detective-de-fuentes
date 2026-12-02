/**
 * Sincronización con el servidor (SPEC fase 6).
 *
 * - Los eventos se guardan primero en IndexedDB (fase 4); aquí solo se envían.
 * - Se envían en lotes; un evento se marca como enviado solo cuando el servidor lo confirma
 *   y si no cambió mientras tanto. Si algo falla (sin señal, servidor caído), queda pendiente
 *   y se reintenta: el servidor no duplica porque el id es único.
 * - Se intenta al abrir la app, al recuperar conexión, poco después de cada actividad y
 *   cada 2 minutos; también con el botón del panel docente.
 */
import type { Estudiante } from '../data/schema';
import {
  cargarEstudiante,
  contarPendientes,
  escribirConfig,
  eventosPendientes,
  leerConfig,
  marcarSincronizados,
  sinControl,
} from './db';

export const TAMANO_LOTE = 200;
const MAX_LOTES_POR_RONDA = 50;
const ESPERA_TRAS_CAMBIO_MS = 5_000;
const INTERVALO_MS = 2 * 60_000;
const TIEMPO_MAXIMO_MS = 20_000;

export interface ConfigSync {
  url: string; // p. ej. https://detective.colegio.edu.co
  clave: string;
}

export interface EstadoSync {
  ultimoIntentoTs: number | null;
  ultimoExitoTs: number | null;
  ultimoError: string | null;
  enviadosTotal: number;
  rechazadosTotal: number;
}

export type ResultadoSync =
  | { estado: 'sin_configurar' }
  | { estado: 'ok'; enviados: number; rechazados: number; pendientes: number }
  | { estado: 'error'; error: string; enviados: number; pendientes: number };

const CLAVE_CONFIG = 'sync';
const CLAVE_ESTADO = 'sync_estado';
const CLAVE_DISPOSITIVO = 'dispositivo_id';

export const normalizarUrl = (url: string) => url.trim().replace(/\/+$/, '');

export async function leerConfigSync(): Promise<ConfigSync | null> {
  return (await leerConfig<ConfigSync>(CLAVE_CONFIG)) ?? null;
}
export async function guardarConfigSync(c: ConfigSync | null): Promise<void> {
  await escribirConfig(CLAVE_CONFIG, c ? { url: normalizarUrl(c.url), clave: c.clave.trim() } : null);
}
export async function leerEstadoSync(): Promise<EstadoSync> {
  return (
    (await leerConfig<EstadoSync>(CLAVE_ESTADO)) ?? {
      ultimoIntentoTs: null,
      ultimoExitoTs: null,
      ultimoError: null,
      enviadosTotal: 0,
      rechazadosTotal: 0,
    }
  );
}

async function dispositivoId(): Promise<string> {
  let id = await leerConfig<string>(CLAVE_DISPOSITIVO);
  if (!id) {
    id = globalThis.crypto?.randomUUID?.() ?? `disp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await escribirConfig(CLAVE_DISPOSITIVO, id);
  }
  return id;
}

const encabezados = (c: ConfigSync) => ({ Authorization: `Bearer ${c.clave}`, 'Content-Type': 'application/json' });

function mensajeError(estado: number): string {
  if (estado === 401) return 'Clave del servidor incorrecta';
  if (estado === 413) return 'Lote demasiado grande';
  return `El servidor respondió ${estado}`;
}

interface Dependencias {
  fetch?: typeof fetch;
  ahora?: () => number;
}

let enCurso: Promise<ResultadoSync> | null = null;

/** Envía todo lo pendiente. Si ya hay una sincronización en curso, devuelve esa misma. */
export function sincronizar(dep: Dependencias = {}): Promise<ResultadoSync> {
  enCurso ??= ronda(dep).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

async function ronda({ fetch: f = globalThis.fetch.bind(globalThis), ahora = Date.now }: Dependencias): Promise<ResultadoSync> {
  const config = await leerConfigSync();
  if (!config?.url || !config.clave) return { estado: 'sin_configurar' };

  const estado = await leerEstadoSync();
  estado.ultimoIntentoTs = ahora();
  let enviados = 0;
  let rechazados = 0;
  try {
    const dispositivo = await dispositivoId();
    for (let lote = 0; lote < MAX_LOTES_POR_RONDA; lote++) {
      const pendientes = await eventosPendientes(TAMANO_LOTE);
      if (!pendientes.length) break;

      // Foto de los estudiantes del lote, con su última actividad (el servidor guarda la más reciente).
      const ultima = new Map<string, number>();
      for (const e of pendientes) ultima.set(e.codigo, Math.max(ultima.get(e.codigo) ?? 0, e.ts));
      const estudiantes = (await Promise.all([...ultima.keys()].map(cargarEstudiante)))
        .filter((e): e is Estudiante => !!e)
        .map((e) => ({ ...e, ultimaActividad: ultima.get(e.codigo) }));

      const r = await f(`${config.url}/api/sincronizar`, {
        method: 'POST',
        headers: encabezados(config),
        body: JSON.stringify({ dispositivoId: dispositivo, eventos: pendientes.map(sinControl), estudiantes }),
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      });
      if (!r.ok) throw new Error(mensajeError(r.status));
      const respuesta = (await r.json()) as { aceptados: string[]; rechazados: { id: string; motivo: string }[] };

      // Los rechazados tampoco se reenvían (el servidor nunca los aceptará); siguen en el CSV del dispositivo.
      const confirmados = new Set([...respuesta.aceptados, ...respuesta.rechazados.map((x) => x.id)]);
      const marcados = await marcarSincronizados(pendientes.filter((e) => confirmados.has(e.id)).map((e) => ({ id: e.id, rev: e._rev })));
      enviados += respuesta.aceptados.length;
      rechazados += respuesta.rechazados.length;
      if (respuesta.rechazados.length) console.warn('[sync] El servidor rechazó eventos', respuesta.rechazados);
      if (marcados === 0) break; // todo cambió mientras se enviaba: se reintenta en la próxima ronda
    }
    Object.assign(estado, {
      ultimoExitoTs: ahora(),
      ultimoError: null,
      enviadosTotal: estado.enviadosTotal + enviados,
      rechazadosTotal: estado.rechazadosTotal + rechazados,
    });
    await escribirConfig(CLAVE_ESTADO, estado);
    return { estado: 'ok', enviados, rechazados, pendientes: await contarPendientes() };
  } catch (err) {
    const error =
      err instanceof TypeError // fetch sin red o servidor caído
        ? 'No se pudo conectar con el servidor'
        : err instanceof Error
          ? err.name === 'TimeoutError'
            ? 'El servidor no respondió a tiempo'
            : err.message
          : String(err);
    Object.assign(estado, { ultimoError: error, enviadosTotal: estado.enviadosTotal + enviados });
    await escribirConfig(CLAVE_ESTADO, estado);
    return { estado: 'error', error: navigator.onLine === false ? 'Sin conexión a internet' : error, enviados, pendientes: await contarPendientes() };
  }
}

/** Prueba la URL y la clave sin enviar nada. */
export async function probarServidor(c: ConfigSync): Promise<{ ok: true; eventos: number; estudiantes: number; dispositivos: number } | { ok: false; error: string }> {
  try {
    const r = await fetch(`${normalizarUrl(c.url)}/api/estado`, { headers: encabezados(c), signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS) });
    if (!r.ok) return { ok: false, error: mensajeError(r.status) };
    return { ok: true, ...(await r.json()) };
  } catch {
    return { ok: false, error: 'No se pudo conectar con el servidor' };
  }
}

/** Descarga un CSV consolidado (todos los dispositivos) desde el servidor. */
export async function descargarDelServidor(c: ConfigSync, archivo: 'eventos.csv' | 'resumen_estudiantes.csv', params: Record<string, string>): Promise<void> {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${normalizarUrl(c.url)}/api/${archivo}${qs ? `?${qs}` : ''}`, { headers: encabezados(c) });
  if (!r.ok) throw new Error(mensajeError(r.status));
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = archivo.replace('.csv', `${params.grupo ? `_${params.grupo}` : ''}_servidor.csv`);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Sincronización automática ────────────────────────────────────────────
let temporizador: ReturnType<typeof setTimeout> | null = null;

/** Llamar después de guardar eventos: sincroniza unos segundos después (agrupa la actividad). */
export function avisarCambios(): void {
  if (temporizador) clearTimeout(temporizador);
  temporizador = setTimeout(() => void sincronizar(), ESPERA_TRAS_CAMBIO_MS);
}

export function iniciarSincronizacionAutomatica(): void {
  setTimeout(() => void sincronizar(), 3_000);
  window.addEventListener('online', () => void sincronizar());
  setInterval(() => {
    if (navigator.onLine !== false) void sincronizar();
  }, INTERVALO_MS);
}
