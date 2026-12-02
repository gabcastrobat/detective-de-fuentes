import { describe, expect, it } from 'vitest';
import { bonoPorRacha, calcularPuntaje, progresoRango, rangoPara, subioDeRango } from '../scoring';

const base = { correcta: true, pistasUsadas: 0, abrioExplicacion: false, rachaAntes: 0 };

describe('XP por respuesta', () => {
  it.each([
    [1, 10],
    [2, 15],
    [3, 20],
    [4, 30],
  ] as const)('correcta en D%i = %i XP', (dificultad, xp) => {
    expect(calcularPuntaje({ ...base, dificultad }).xpBase).toBe(xp);
  });

  it('cada pista usada reduce el XP a la mitad', () => {
    expect(calcularPuntaje({ ...base, dificultad: 3, pistasUsadas: 1 }).xpBase).toBe(10);
    expect(calcularPuntaje({ ...base, dificultad: 3, pistasUsadas: 2 }).xpBase).toBe(5);
  });

  it('redondea los medios (D2 con una pista = 7,5 → 8)', () => {
    expect(calcularPuntaje({ ...base, dificultad: 2, pistasUsadas: 1 }).xpBase).toBe(8);
  });

  it('incorrecta da 2 XP solo si abre la explicación', () => {
    expect(calcularPuntaje({ ...base, dificultad: 4, correcta: false }).total).toBe(0);
    expect(calcularPuntaje({ ...base, dificultad: 4, correcta: false, abrioExplicacion: true }).total).toBe(2);
  });

  it('las pistas no afectan los 2 XP de una incorrecta', () => {
    expect(calcularPuntaje({ ...base, dificultad: 1, correcta: false, abrioExplicacion: true, pistasUsadas: 2 }).total).toBe(2);
  });
});

describe('rachas', () => {
  it('la racha sube con cada acierto y se reinicia al fallar', () => {
    expect(calcularPuntaje({ ...base, dificultad: 1, rachaAntes: 4 }).rachaDespues).toBe(5);
    expect(calcularPuntaje({ ...base, dificultad: 1, rachaAntes: 4, correcta: false }).rachaDespues).toBe(0);
  });

  it('3 seguidas = +5, 5 seguidas = +15', () => {
    expect(calcularPuntaje({ ...base, dificultad: 1, rachaAntes: 2 })).toMatchObject({ bonoRacha: 5, total: 15 });
    expect(calcularPuntaje({ ...base, dificultad: 1, rachaAntes: 4 })).toMatchObject({ bonoRacha: 15, total: 25 });
  });

  it('bono por racha en cada paso', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15].map(bonoPorRacha)).toEqual([0, 0, 5, 0, 15, 0, 0, 0, 0, 15, 15]);
  });

  it('un fallo no da bono de racha', () => {
    expect(calcularPuntaje({ ...base, dificultad: 1, rachaAntes: 2, correcta: false }).bonoRacha).toBe(0);
  });
});

describe('rangos', () => {
  it.each([
    [0, 'Cadete'],
    [199, 'Cadete'],
    [200, 'Agente'],
    [599, 'Agente'],
    [600, 'Inspector'],
    [1200, 'Detective'],
    [1999, 'Detective'],
    [2000, 'Detective Jefe'],
    [9999, 'Detective Jefe'],
  ] as const)('%i XP → %s', (xp, rango) => {
    expect(rangoPara(xp)).toBe(rango);
  });

  it('progreso hacia el siguiente rango', () => {
    expect(progresoRango(340)).toEqual({ rango: 'Agente', siguiente: 'Inspector', xpEnRango: 140, xpParaSiguiente: 260, fraccion: 0.35 });
  });

  it('en el rango máximo la barra está llena', () => {
    expect(progresoRango(2500)).toMatchObject({ rango: 'Detective Jefe', siguiente: null, xpParaSiguiente: null, fraccion: 1 });
  });

  it('detecta el paso de rango', () => {
    expect(subioDeRango(195, 205)).toBe(true);
    expect(subioDeRango(205, 215)).toBe(false);
  });
});
