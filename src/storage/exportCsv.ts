/**
 * Exportación CSV (SPEC §9): eventos.csv y resumen_estudiantes.csv.
 *
 * - UTF-8 con BOM: Excel muestra bien las tildes y la ñ.
 * - Separador ";" por defecto: en Excel en español (coma decimal, como es-CO) el separador
 *   de listas es ";" y con "," todo quedaría en una sola columna. Para R o Python se puede usar ",".
 * - Sí/no como 1/0; fechas como 'AAAA-MM-DD HH:MM:SS' en hora de Colombia.
 */
import { COMPETENCIAS, type EventoRegistro } from '../data/schema';
import { fechaHoraLocal, type ResumenEstudiante } from './resumen';

export type Separador = ';' | ',';
const BOM = '﻿';

export function celda(v: unknown, sep: Separador): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  // Evita que Excel interprete el texto como fórmula (inyección CSV).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (s.includes(sep) || /["\r\n]/.test(s) || s !== s.trim()) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function aCsv(columnas: string[], filas: unknown[][], sep: Separador = ';'): string {
  const lineas = [columnas, ...filas].map((f) => f.map((v) => celda(v, sep)).join(sep));
  return BOM + lineas.join('\r\n') + '\r\n';
}

export const COLUMNAS_EVENTOS = [
  'id',
  'fecha_hora_colombia',
  'ts',
  'codigo',
  'sesionId',
  'evento',
  'itemId',
  'competencia',
  'dificultad',
  'respuesta',
  'correcta',
  'tiempoMs',
  'pistasUsadas',
  'abrioExplicacion',
  'nivelAntes',
  'nivelDespues',
  'xpGanado',
  'modo',
  'motivo',
  'detalle',
] as const;

export function csvEventos(eventos: EventoRegistro[], sep: Separador = ';'): string {
  const filas = eventos.map((e) =>
    COLUMNAS_EVENTOS.map((c) => (c === 'fecha_hora_colombia' ? fechaHoraLocal(e.ts) : e[c as keyof EventoRegistro])),
  );
  return aCsv([...COLUMNAS_EVENTOS], filas, sep);
}

export const COLUMNAS_RESUMEN = [
  'codigo',
  'alias',
  'grupo',
  'diagnostico_completo',
  'nivel_PS',
  'nivel_IAP',
  'nivel_PRS',
  'xp',
  'rango',
  'casos_respondidos',
  'aciertos',
  'pct_acierto',
  ...COMPETENCIAS.flatMap((c) => [`respuestas_${c}`, `aciertos_${c}`, `pct_acierto_${c}`]),
  'pistas_usadas',
  'explicaciones_abiertas',
  'tiempo_promedio_s',
  'sesiones',
  'insignias',
  'primera_actividad',
  'ultima_actividad',
];

export function csvResumen(resumen: ResumenEstudiante[], sep: Separador = ';'): string {
  const filas = resumen.map((r) => [
    r.codigo,
    r.alias,
    r.grupo,
    r.diagnosticoCompleto,
    r.niveles?.PS,
    r.niveles?.IAP,
    r.niveles?.PRS,
    r.xp,
    r.rango,
    r.respuestas,
    r.aciertos,
    r.pct,
    ...COMPETENCIAS.flatMap((c) => [r.porCompetencia[c].respuestas, r.porCompetencia[c].aciertos, r.porCompetencia[c].pct]),
    r.pistas,
    r.explicaciones,
    r.tiempoPromedioS,
    r.sesiones,
    r.insignias.join(' '),
    r.primeraActividad ? fechaHoraLocal(r.primeraActividad) : null,
    r.ultimaActividad ? fechaHoraLocal(r.ultimaActividad) : null,
  ]);
  return aCsv(COLUMNAS_RESUMEN, filas, sep);
}

/** Descarga un archivo de texto (funciona sin conexión: no sale del dispositivo). */
export function descargarCsv(nombre: string, contenido: string): void {
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
