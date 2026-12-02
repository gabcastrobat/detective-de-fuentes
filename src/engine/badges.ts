/**
 * Insignias (SPEC §4). Las estadísticas se acumulan con funciones puras y las
 * reglas se evalúan sobre ellas, así la pantalla de Insignias puede mostrar el
 * progreso hacia cada una.
 */
import type { Competencia, TipoFuente } from '../data/schema';

/** Colombia: UTC−5, sin horario de verano. */
export const OFFSET_COLOMBIA_MIN = -300;

export interface EstadisticasInsignias {
  correctasPorCompetencia: Record<Competencia, number>;
  correctasPorTipoFuente: Partial<Record<TipoFuente, number>>;
  explicacionesAbiertas: number;
  diasJugados: string[]; // 'AAAA-MM-DD' en hora de Colombia, sin repetir
}

export type EventoInsignias =
  | { tipo: 'respuesta'; ts: number; competencia: Competencia; tipoFuente: TipoFuente; correcta: boolean }
  | { tipo: 'ver_explicacion'; ts: number };

export interface DefinicionInsignia {
  id: string;
  nombre: string;
  descripcion: string;
  meta: number;
  progreso: (s: EstadisticasInsignias) => number;
}

export const INSIGNIAS: DefinicionInsignia[] = [
  {
    id: 'ojo-de-halcon',
    nombre: 'Ojo de halcón',
    descripcion: 'Resuelve bien 10 casos con gráficas.',
    meta: 10,
    progreso: (s) => s.correctasPorTipoFuente.grafica ?? 0,
  },
  {
    id: 'escucha-a-todos',
    nombre: 'Escucha a todos',
    descripcion: 'Resuelve bien 10 casos de la División Testigos.',
    meta: 10,
    progreso: (s) => s.correctasPorCompetencia.IAP,
  },
  {
    id: 'todo-esta-conectado',
    nombre: 'Todo está conectado',
    descripcion: 'Resuelve bien 10 casos de la División Conexiones.',
    meta: 10,
    progreso: (s) => s.correctasPorCompetencia.PRS,
  },
  {
    id: 'constitucional',
    nombre: 'Constitucional',
    descripcion: 'Resuelve bien 10 casos de la División Archivo.',
    meta: 10,
    progreso: (s) => s.correctasPorCompetencia.PS,
  },
  {
    id: 'sin-rendirse',
    nombre: 'Sin rendirse',
    descripcion: 'Abre 20 explicaciones para aprender de tus errores.',
    meta: 20,
    progreso: (s) => s.explicacionesAbiertas,
  },
  {
    id: 'constante',
    nombre: 'Constante',
    descripcion: 'Juega en 5 días distintos.',
    meta: 5,
    progreso: (s) => s.diasJugados.length,
  },
];

export function estadisticasIniciales(): EstadisticasInsignias {
  return { correctasPorCompetencia: { PS: 0, IAP: 0, PRS: 0 }, correctasPorTipoFuente: {}, explicacionesAbiertas: 0, diasJugados: [] };
}

/** Día calendario ('AAAA-MM-DD') de un timestamp en la zona horaria dada. */
export function diaLocal(ts: number, offsetMin = OFFSET_COLOMBIA_MIN): string {
  return new Date(ts + offsetMin * 60_000).toISOString().slice(0, 10);
}

export function actualizarEstadisticas(s: EstadisticasInsignias, e: EventoInsignias): EstadisticasInsignias {
  const dia = diaLocal(e.ts);
  const diasJugados = s.diasJugados.includes(dia) ? s.diasJugados : [...s.diasJugados, dia];

  if (e.tipo === 'ver_explicacion') {
    return { ...s, explicacionesAbiertas: s.explicacionesAbiertas + 1, diasJugados };
  }
  if (!e.correcta) return { ...s, diasJugados };
  return {
    ...s,
    diasJugados,
    correctasPorCompetencia: { ...s.correctasPorCompetencia, [e.competencia]: s.correctasPorCompetencia[e.competencia] + 1 },
    correctasPorTipoFuente: { ...s.correctasPorTipoFuente, [e.tipoFuente]: (s.correctasPorTipoFuente[e.tipoFuente] ?? 0) + 1 },
  };
}

/** Insignias recién ganadas (las que ya tenía no se repiten). */
export function nuevasInsignias(s: EstadisticasInsignias, yaObtenidas: string[]): string[] {
  return INSIGNIAS.filter((b) => !yaObtenidas.includes(b.id) && b.progreso(s) >= b.meta).map((b) => b.id);
}

/** Progreso de cada insignia para la pantalla de Insignias. */
export function progresoInsignias(s: EstadisticasInsignias, yaObtenidas: string[]) {
  return INSIGNIAS.map((b) => ({
    id: b.id,
    nombre: b.nombre,
    descripcion: b.descripcion,
    meta: b.meta,
    actual: Math.min(b.meta, b.progreso(s)),
    obtenida: yaObtenidas.includes(b.id),
  }));
}
