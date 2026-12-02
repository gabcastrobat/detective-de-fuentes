import { describe, expect, it } from 'vitest';
import { ejeBonito } from '../escala';

const marcas = (max: number) => {
  const e = ejeBonito(max);
  return Array.from({ length: e.divisiones + 1 }, (_, k) => +(e.paso * k).toFixed(6));
};

describe('ejeBonito', () => {
  it.each([
    [13.1, [0, 5, 10, 15]],
    [150, [0, 50, 100, 150]],
    [5000, [0, 1000, 2000, 3000, 4000, 5000]],
    [0.8, [0, 0.2, 0.4, 0.6, 0.8]],
    [3400, [0, 1000, 2000, 3000, 4000]],
  ])('máximo %d → %j', (max, esperado) => {
    expect(marcas(max)).toEqual(esperado);
  });

  it('el tope siempre cubre el máximo y hay como mucho 5 divisiones', () => {
    for (const max of [1, 7, 13.1, 99, 101, 999, 1234, 98765]) {
      const e = ejeBonito(max);
      expect(e.tope).toBeGreaterThanOrEqual(max);
      expect(e.divisiones).toBeLessThanOrEqual(5);
    }
  });

  it('valores no positivos dan un eje por defecto', () => {
    expect(ejeBonito(0).tope).toBe(1);
  });
});
