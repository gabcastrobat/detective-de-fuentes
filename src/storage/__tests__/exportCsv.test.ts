import { describe, expect, it } from 'vitest';
import type { EventoRegistro } from '../../data/schema';
import { crearEstudiante } from '../../state/juego';
import { aCsv, celda, COLUMNAS_EVENTOS, COLUMNAS_RESUMEN, csvEventos, csvResumen } from '../exportCsv';
import { fechaHoraLocal, inicioSemana, progresoMision, resumirEstudiantes } from '../resumen';

const T0 = Date.UTC(2026, 11, 2, 15); // miércoles 2 dic 2026, 10:00 en Colombia
const DIA = 86_400_000;

let n = 0;
const ev = (codigo: string, evento: EventoRegistro['evento'], extra: Partial<EventoRegistro> = {}): EventoRegistro => ({
  id: `s-${++n}`,
  ts: T0,
  codigo,
  sesionId: `ses-${codigo}`,
  evento,
  ...extra,
});

describe('celda CSV', () => {
  it('escapa separador, comillas y saltos de línea', () => {
    expect(celda('a;b', ';')).toBe('"a;b"');
    expect(celda('a,b', ';')).toBe('a,b');
    expect(celda('a,b', ',')).toBe('"a,b"');
    expect(celda('dijo "no"', ';')).toBe('"dijo ""no"""');
    expect(celda('dos\nlíneas', ';')).toBe('"dos\nlíneas"');
  });

  it('1/0 para sí/no, vacío para nulos y números tal cual', () => {
    expect([true, false, null, undefined, 15, 0].map((v) => celda(v, ';'))).toEqual(['1', '0', '', '', '15', '0']);
  });

  it('neutraliza fórmulas (inyección CSV) en textos', () => {
    expect(celda('=HYPERLINK("x")', ',')).toBe('"\'=HYPERLINK(""x"")"');
    expect(celda('+57', ';')).toBe("'+57");
    expect(celda(-3, ';')).toBe('-3'); // los números negativos no se tocan
  });
});

describe('archivo CSV', () => {
  it('empieza con BOM UTF-8 y usa CRLF', () => {
    const csv = aCsv(['a', 'b'], [[1, 'ñandú']]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe('﻿a;b\r\n1;ñandú\r\n');
  });

  it('los bytes UTF-8 incluyen EF BB BF al inicio y las tildes bien codificadas', () => {
    const bytes = new TextEncoder().encode(aCsv(['x'], [['Cóndor']]));
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe('x\r\nCóndor\r\n');
  });

  it('eventos.csv: una fila por evento con todas las columnas', () => {
    const eventos = [ev('IEPLT-11A-07', 'respuesta', { itemId: 'PS-D2-001', competencia: 'PS', dificultad: 2, respuesta: 'B', correcta: true, tiempoMs: 41200, pistasUsadas: 0, abrioExplicacion: false, nivelAntes: 2, nivelDespues: 2, xpGanado: 15, modo: 'normal', motivo: 'nuevo' })];
    const lineas = csvEventos(eventos).slice(1).trim().split('\r\n');
    expect(lineas[0].split(';')).toEqual([...COLUMNAS_EVENTOS]);
    const fila = Object.fromEntries(COLUMNAS_EVENTOS.map((c, i) => [c, lineas[1].split(';')[i]]));
    expect(fila).toMatchObject({ fecha_hora_colombia: '2026-12-02 10:00:00', evento: 'respuesta', correcta: '1', abrioExplicacion: '0', xpGanado: '15', tiempoMs: '41200' });
  });

  it('resumen_estudiantes.csv: una fila por estudiante, sin datos personales', () => {
    const e = crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0);
    const csv = csvResumen(resumirEstudiantes([e], []));
    const [cab, fila] = csv.slice(1).trim().split('\r\n');
    expect(cab.split(';')).toEqual(COLUMNAS_RESUMEN);
    expect(fila.startsWith('IEPLT-11A-07;Detective Cóndor;11A;0;1;1;1;0;Cadete;0;0;;')).toBe(true);
  });
});

describe('resumen por estudiante', () => {
  const A = 'IEPLT-11A-01';
  const B = 'IEPLT-11B-02';
  const eventos = [
    ev(A, 'inicio_sesion'),
    ev(A, 'respuesta', { competencia: 'PS', correcta: true, tiempoMs: 10_000 }),
    ev(A, 'respuesta', { competencia: 'PS', correcta: false, tiempoMs: 20_000 }),
    ev(A, 'respuesta', { competencia: 'PS', correcta: true, tiempoMs: 30_000 }),
    ev(A, 'respuesta', { competencia: 'IAP', correcta: false, tiempoMs: 40_000 }),
    ev(A, 'pista'),
    ev(A, 'ver_explicacion'),
    ev(B, 'inicio_sesion', { ts: T0 + DIA }),
  ];
  const r = resumirEstudiantes([crearEstudiante(A, 'Detective Puma', '🐆', T0), crearEstudiante(B, 'Detective Búho', '🦉', T0)], eventos);

  it('cuenta casos, aciertos y % por competencia', () => {
    const a = r.find((x) => x.codigo === A)!;
    expect(a).toMatchObject({ respuestas: 4, aciertos: 2, pct: 50, pistas: 1, explicaciones: 1, tiempoPromedioS: 25, sesiones: 1 });
    expect(a.porCompetencia.PS).toEqual({ respuestas: 3, aciertos: 2, pct: 67 });
    expect(a.porCompetencia.IAP).toEqual({ respuestas: 1, aciertos: 0, pct: 0 });
    expect(a.porCompetencia.PRS).toEqual({ respuestas: 0, aciertos: 0, pct: null });
  });

  it('incluye estudiantes sin respuestas y ordena por grupo', () => {
    expect(r.map((x) => x.grupo)).toEqual(['11A', '11B']);
    expect(r[1]).toMatchObject({ respuestas: 0, pct: null, tiempoPromedioS: null });
  });
});

describe('fechas y misión del curso', () => {
  it('hora de Colombia (UTC−5)', () => {
    expect(fechaHoraLocal(Date.UTC(2026, 11, 3, 2, 30))).toBe('2026-12-02 21:30:00');
  });

  it('la semana empieza el lunes a las 00:00 en Colombia', () => {
    const lunes = Date.UTC(2026, 10, 30, 5); // lunes 30 nov 2026 00:00 Colombia
    expect(inicioSemana(T0)).toBe(lunes);
    expect(inicioSemana(lunes)).toBe(lunes);
    expect(inicioSemana(lunes - 1)).toBe(lunes - 7 * DIA); // domingo 23:59:59
  });

  it('cuenta respuestas de la semana, por grupo', () => {
    const evs = [
      ev('IEPLT-11A-01', 'respuesta'),
      ev('IEPLT-11A-01', 'respuesta', { ts: T0 - 7 * DIA }), // semana pasada
      ev('IEPLT-11B-02', 'respuesta'),
      ev('IEPLT-11A-01', 'pista'),
    ];
    expect(progresoMision(evs, T0).casos).toBe(2);
    expect(progresoMision(evs, T0, '11A').casos).toBe(1);
  });
});
