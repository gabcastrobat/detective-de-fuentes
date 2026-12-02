/**
 * IndexedDB (SPEC §9): todo queda en el dispositivo y funciona sin internet.
 *
 * Almacenes:
 * - estudiantes  (clave: codigo)
 * - eventos      (clave: id; índices por codigo, sesionId y ts). Las escrituras usan put
 *                con id fijo, así que repetir una escritura no duplica eventos.
 * - config       (clave libre): PIN, meta de la misión, estudiante actual, diagnóstico en curso…
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Estudiante, EventoRegistro } from '../data/schema';

export const NOMBRE_DB = 'detective-de-fuentes';
const VERSION_DB = 2;

/**
 * Evento tal como se guarda: con control de sincronización (fase 6).
 * `_rev` sube con cada escritura; `_pendiente` = 1 mientras el servidor no tenga esa revisión.
 */
export type EventoGuardado = EventoRegistro & { _rev: number; _pendiente: 0 | 1 };

interface EsquemaDB extends DBSchema {
  estudiantes: { key: string; value: Estudiante };
  eventos: {
    key: string;
    value: EventoGuardado;
    indexes: { porCodigo: string; porSesion: string; porTs: number; porPendiente: number };
  };
  config: { key: string; value: unknown };
}

/** Operación sobre el registro de eventos, en el orden en que ocurrió. `clave` es única (sesión:número). */
export type OpRegistro =
  | { clave: string; op: 'nuevo'; evento: EventoRegistro }
  | { clave: string; op: 'actualizar'; id: string; cambios: Partial<EventoRegistro> };

let conexion: Promise<IDBPDatabase<EsquemaDB>> | null = null;

export function db(): Promise<IDBPDatabase<EsquemaDB>> {
  conexion ??= openDB<EsquemaDB>(NOMBRE_DB, VERSION_DB, {
    async upgrade(base, versionAnterior, _nueva, tx) {
      if (versionAnterior < 1) {
        base.createObjectStore('estudiantes', { keyPath: 'codigo' });
        const eventos = base.createObjectStore('eventos', { keyPath: 'id' });
        eventos.createIndex('porCodigo', 'codigo');
        eventos.createIndex('porSesion', 'sesionId');
        eventos.createIndex('porTs', 'ts');
        base.createObjectStore('config');
      }
      if (versionAnterior < 2) {
        // Fase 6: lo registrado antes queda pendiente de enviar al servidor.
        const eventos = tx.objectStore('eventos');
        eventos.createIndex('porPendiente', '_pendiente');
        for (let c = await eventos.openCursor(); c; c = await c.continue()) {
          await c.update({ ...c.value, _rev: c.value._rev ?? 1, _pendiente: 1 });
        }
      }
    },
  });
  return conexion;
}

/** Solo para pruebas: cierra la conexión para poder borrar la base. */
export async function cerrarDB(): Promise<void> {
  if (conexion) (await conexion).close();
  conexion = null;
}

/** Pide al navegador no borrar los datos cuando falte espacio (Android suele aceptarlo en PWAs instaladas). */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

// ── Estudiantes ──────────────────────────────────────────────────────────
export async function guardarEstudiante(e: Estudiante): Promise<void> {
  await (await db()).put('estudiantes', e);
}
export async function cargarEstudiante(codigo: string): Promise<Estudiante | null> {
  return (await (await db()).get('estudiantes', codigo)) ?? null;
}
export async function todosLosEstudiantes(): Promise<Estudiante[]> {
  return (await db()).getAll('estudiantes');
}

// ── Config ───────────────────────────────────────────────────────────────
export async function leerConfig<T>(clave: string): Promise<T | undefined> {
  return (await (await db()).get('config', clave)) as T | undefined;
}
export async function escribirConfig(clave: string, valor: unknown): Promise<void> {
  await (await db()).put('config', valor, clave);
}
export async function borrarConfig(clave: string): Promise<void> {
  await (await db()).delete('config', clave);
}

// ── Eventos ──────────────────────────────────────────────────────────────
/**
 * Aplica las operaciones en orden, en una sola transacción. Toda escritura sube `_rev`
 * y deja el evento pendiente de sincronizar.
 */
export async function aplicarOps(ops: OpRegistro[]): Promise<void> {
  if (!ops.length) return;
  const tx = (await db()).transaction('eventos', 'readwrite');
  for (const o of ops) {
    const actual = await tx.store.get(o.op === 'nuevo' ? o.evento.id : o.id);
    if (o.op === 'nuevo') {
      // Reescribir un evento idéntico (reintento, StrictMode) no lo vuelve a marcar.
      if (actual && mismoContenido(actual, o.evento)) continue;
      await tx.store.put({ ...o.evento, _rev: (actual?._rev ?? 0) + 1, _pendiente: 1 });
    } else if (actual) {
      const nuevo = { ...actual, ...o.cambios };
      if (mismoContenido(actual, nuevo)) continue;
      await tx.store.put({ ...nuevo, _rev: actual._rev + 1, _pendiente: 1 });
    } else {
      console.warn(`[db] No existe el evento ${o.id} para actualizar`);
    }
  }
  await tx.done;
}

/** Quita los campos de control: lo que se exporta o se envía es solo el evento. */
export function sinControl({ _rev: _r, _pendiente: _p, ...evento }: EventoGuardado): EventoRegistro {
  return evento;
}
const mismoContenido = (a: EventoGuardado, b: EventoRegistro) =>
  JSON.stringify(sinControl(a)) === JSON.stringify(sinControl(b as EventoGuardado));

export async function todosLosEventos(): Promise<EventoRegistro[]> {
  const eventos = await (await db()).getAll('eventos');
  return eventos.map(sinControl).sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id, 'en', { numeric: true }));
}

// ── Sincronización (fase 6) ──────────────────────────────────────────────
export async function eventosPendientes(limite: number): Promise<EventoGuardado[]> {
  return (await db()).getAllFromIndex('eventos', 'porPendiente', 1, limite);
}

export async function contarPendientes(): Promise<number> {
  return (await db()).countFromIndex('eventos', 'porPendiente', 1);
}

/**
 * Marca como enviados los eventos que el servidor confirmó, solo si no cambiaron
 * mientras tanto (misma `_rev`). Si cambiaron, quedan pendientes y se reenvían.
 */
export async function marcarSincronizados(enviados: { id: string; rev: number }[]): Promise<number> {
  const tx = (await db()).transaction('eventos', 'readwrite');
  let marcados = 0;
  for (const { id, rev } of enviados) {
    const actual = await tx.store.get(id);
    if (actual && actual._rev === rev && actual._pendiente === 1) {
      await tx.store.put({ ...actual, _pendiente: 0 });
      marcados++;
    }
  }
  await tx.done;
  return marcados;
}

// ── Migración desde la versión provisional (fase 3, localStorage) ────────
export async function migrarDesdeLocalStorage(): Promise<number> {
  let crudo: string | null = null;
  try {
    crudo = localStorage.getItem('ddf:estudiantes');
  } catch {
    return 0;
  }
  if (!crudo) return 0;
  const mapa = JSON.parse(crudo) as Record<string, Estudiante>;
  const base = await db();
  const tx = base.transaction(['estudiantes', 'config'], 'readwrite');
  for (const e of Object.values(mapa)) {
    if (!(await tx.objectStore('estudiantes').get(e.codigo))) await tx.objectStore('estudiantes').put(e);
    const diag = localStorage.getItem(`ddf:diagnostico:${e.codigo}`);
    if (diag) await tx.objectStore('config').put(JSON.parse(diag), `diagnostico:${e.codigo}`);
  }
  const actual = localStorage.getItem('ddf:actual');
  if (actual) await tx.objectStore('config').put(actual, 'actual');
  await tx.done;
  for (const k of Object.keys(localStorage)) if (k.startsWith('ddf:')) localStorage.removeItem(k);
  return Object.keys(mapa).length;
}
