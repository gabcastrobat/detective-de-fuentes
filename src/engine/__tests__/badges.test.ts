import { describe, expect, it } from 'vitest';
import {
  actualizarEstadisticas,
  diaLocal,
  estadisticasIniciales,
  INSIGNIAS,
  nuevasInsignias,
  progresoInsignias,
  type EventoInsignias,
  type EstadisticasInsignias,
} from '../badges';
import type { Competencia, TipoFuente } from '../../data/schema';
import { AHORA, DIA } from './helpers';

const respuesta = (competencia: Competencia, tipoFuente: TipoFuente, correcta = true, ts = AHORA): EventoInsignias => ({
  tipo: 'respuesta',
  ts,
  competencia,
  tipoFuente,
  correcta,
});

const aplicar = (eventos: EventoInsignias[], s = estadisticasIniciales()): EstadisticasInsignias =>
  eventos.reduce(actualizarEstadisticas, s);

const repetir = <T>(n: number, f: (k: number) => T) => Array.from({ length: n }, (_, k) => f(k));

describe('insignias', () => {
  it('hay 6 insignias con ids únicos', () => {
    expect(new Set(INSIGNIAS.map((b) => b.id)).size).toBe(6);
  });

  it.each([
    ['constitucional', 'PS', 'texto'],
    ['escucha-a-todos', 'IAP', 'testimonios'],
    ['todo-esta-conectado', 'PRS', 'tabla'],
  ] as const)('%s se gana con 10 correctas de %s', (id, comp, tipo) => {
    const nueve = aplicar(repetir(9, () => respuesta(comp, tipo)));
    expect(nuevasInsignias(nueve, [])).not.toContain(id);
    const diez = actualizarEstadisticas(nueve, respuesta(comp, tipo));
    expect(nuevasInsignias(diez, [])).toContain(id);
  });

  it('las incorrectas no cuentan', () => {
    const s = aplicar(repetir(15, () => respuesta('PS', 'texto', false)));
    expect(nuevasInsignias(s, [])).toEqual([]);
  });

  it('ojo-de-halcon cuenta solo gráficas correctas, de cualquier competencia', () => {
    const s = aplicar([
      ...repetir(4, () => respuesta('PS', 'grafica')),
      ...repetir(4, () => respuesta('PRS', 'grafica')),
      ...repetir(5, () => respuesta('IAP', 'tabla')),
      respuesta('IAP', 'grafica', false),
    ]);
    expect(nuevasInsignias(s, [])).not.toContain('ojo-de-halcon');
    const s2 = aplicar([respuesta('IAP', 'grafica'), respuesta('IAP', 'grafica')], s);
    expect(nuevasInsignias(s2, [])).toContain('ojo-de-halcon');
  });

  it('sin-rendirse se gana al abrir 20 explicaciones', () => {
    const ver = (): EventoInsignias => ({ tipo: 'ver_explicacion', ts: AHORA });
    expect(nuevasInsignias(aplicar(repetir(19, ver)), [])).not.toContain('sin-rendirse');
    expect(nuevasInsignias(aplicar(repetir(20, ver)), [])).toContain('sin-rendirse');
  });

  it('constante se gana con 5 días distintos (el mismo día no suma dos veces)', () => {
    const mismoDia = aplicar(repetir(10, (k) => respuesta('PS', 'texto', false, AHORA + k * 60_000)));
    expect(mismoDia.diasJugados).toHaveLength(1);
    const cuatro = aplicar(repetir(4, (k) => respuesta('PS', 'texto', false, AHORA + k * DIA)));
    expect(nuevasInsignias(cuatro, [])).not.toContain('constante');
    const cinco = actualizarEstadisticas(cuatro, { tipo: 'ver_explicacion', ts: AHORA + 4 * DIA });
    expect(nuevasInsignias(cinco, [])).toContain('constante');
  });

  it('el día se cuenta en hora de Colombia (UTC−5)', () => {
    // 3 dic 02:00 UTC = 2 dic 21:00 en Colombia
    expect(diaLocal(Date.UTC(2026, 11, 3, 2, 0))).toBe('2026-12-02');
    expect(diaLocal(Date.UTC(2026, 11, 3, 5, 0))).toBe('2026-12-03');
  });

  it('no devuelve insignias ya obtenidas', () => {
    const s = aplicar(repetir(10, () => respuesta('PS', 'texto')));
    expect(nuevasInsignias(s, ['constitucional'])).toEqual([]);
  });

  it('progresoInsignias limita el avance a la meta y marca las obtenidas', () => {
    const s = aplicar(repetir(12, () => respuesta('PS', 'texto')));
    const p = progresoInsignias(s, ['constitucional']).find((b) => b.id === 'constitucional')!;
    expect(p).toMatchObject({ actual: 10, meta: 10, obtenida: true });
  });

  it('no muta las estadísticas de entrada', () => {
    const s = estadisticasIniciales();
    const copia = structuredClone(s);
    actualizarEstadisticas(s, respuesta('PS', 'grafica'));
    expect(s).toEqual(copia);
  });
});
