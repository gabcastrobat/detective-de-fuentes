/**
 * Resúmenes para el panel docente y resumen_estudiantes.csv. Funciones puras:
 * los eventos son la fuente de verdad de lo que hizo cada estudiante.
 */
import { COMPETENCIAS, type Competencia, type Estudiante, type EventoRegistro, type Nivel, type Rango } from '../data/schema';
import { OFFSET_COLOMBIA_MIN } from '../engine/badges';

const MS_DIA = 24 * 60 * 60 * 1000;

export interface ResumenCompetencia {
  respuestas: number;
  aciertos: number;
  pct: number | null; // % de acierto, entero; null si no ha respondido
}

export interface ResumenEstudiante {
  codigo: string;
  alias: string;
  grupo: string;
  niveles: Record<Competencia, Nivel> | null;
  xp: number;
  rango: Rango | '';
  insignias: string[];
  diagnosticoCompleto: boolean;
  respuestas: number;
  aciertos: number;
  pct: number | null;
  porCompetencia: Record<Competencia, ResumenCompetencia>;
  pistas: number;
  explicaciones: number;
  tiempoPromedioS: number | null;
  sesiones: number;
  primeraActividad: number | null;
  ultimaActividad: number | null;
}

const porcentaje = (a: number, n: number) => (n ? Math.round((100 * a) / n) : null);

export function resumirEstudiantes(estudiantes: Estudiante[], eventos: EventoRegistro[]): ResumenEstudiante[] {
  const porCodigo = new Map<string, EventoRegistro[]>();
  for (const ev of eventos) porCodigo.set(ev.codigo, [...(porCodigo.get(ev.codigo) ?? []), ev]);

  const conocidos = new Map(estudiantes.map((e) => [e.codigo, e]));
  // Códigos que solo aparecen en eventos (no debería pasar, pero no se pierden).
  const codigos = [...new Set([...conocidos.keys(), ...porCodigo.keys()])];

  return codigos
    .map((codigo): ResumenEstudiante => {
      const e = conocidos.get(codigo);
      const evs = porCodigo.get(codigo) ?? [];
      const respuestas = evs.filter((x) => x.evento === 'respuesta');
      const porCompetencia = Object.fromEntries(
        COMPETENCIAS.map((c) => {
          const rs = respuestas.filter((r) => r.competencia === c);
          const a = rs.filter((r) => r.correcta).length;
          return [c, { respuestas: rs.length, aciertos: a, pct: porcentaje(a, rs.length) }];
        }),
      ) as Record<Competencia, ResumenCompetencia>;
      const aciertos = respuestas.filter((r) => r.correcta).length;
      const tiempos = respuestas.map((r) => r.tiempoMs).filter((t): t is number => typeof t === 'number');
      const ts = evs.map((x) => x.ts);
      return {
        codigo,
        alias: e?.alias ?? '',
        grupo: e?.grupo ?? codigo.split('-')[1] ?? '',
        niveles: e?.niveles ?? null,
        xp: e?.xp ?? 0,
        rango: e?.rango ?? '',
        insignias: e?.insignias ?? [],
        diagnosticoCompleto: e?.diagnosticoCompleto ?? false,
        respuestas: respuestas.length,
        aciertos,
        pct: porcentaje(aciertos, respuestas.length),
        porCompetencia,
        pistas: evs.filter((x) => x.evento === 'pista').length,
        explicaciones: evs.filter((x) => x.evento === 'ver_explicacion').length,
        tiempoPromedioS: tiempos.length ? Math.round(tiempos.reduce((s, t) => s + t, 0) / tiempos.length / 1000) : null,
        sesiones: new Set(evs.filter((x) => x.evento === 'inicio_sesion').map((x) => x.sesionId)).size,
        primeraActividad: ts.length ? Math.min(...ts) : null,
        ultimaActividad: ts.length ? Math.max(...ts) : null,
      };
    })
    .sort((a, b) => a.grupo.localeCompare(b.grupo) || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
}

// ── Fechas en hora de Colombia ───────────────────────────────────────────
/** 'AAAA-MM-DD HH:MM:SS' en hora de Colombia (Excel lo reconoce como fecha y hora). */
export function fechaHoraLocal(ts: number, offsetMin = OFFSET_COLOMBIA_MIN): string {
  return new Date(ts + offsetMin * 60_000).toISOString().slice(0, 19).replace('T', ' ');
}

/** Lunes 00:00 (hora de Colombia) de la semana de `ts`, como timestamp UTC. */
export function inicioSemana(ts: number, offsetMin = OFFSET_COLOMBIA_MIN): number {
  const local = ts + offsetMin * 60_000;
  const medianoche = Math.floor(local / MS_DIA) * MS_DIA;
  const diasDesdeLunes = (new Date(medianoche).getUTCDay() + 6) % 7;
  return medianoche - diasDesdeLunes * MS_DIA - offsetMin * 60_000;
}

// ── Misión del curso ─────────────────────────────────────────────────────
export const META_MISION_POR_DEFECTO = 300;

/** Casos resueltos (respuestas, de cualquier modo) por el grupo en la semana actual. */
export function progresoMision(eventos: EventoRegistro[], ahora: number, grupo?: string) {
  const desde = inicioSemana(ahora);
  const casos = eventos.filter(
    (e) => e.evento === 'respuesta' && e.ts >= desde && e.ts <= ahora && (!grupo || e.codigo.split('-')[1] === grupo),
  ).length;
  return { casos, desde };
}
