import { describe, expect, it } from 'vitest';
import { sinPrefijo } from '../texto';

describe('sinPrefijo', () => {
  it.each([
    ['Pista 1: fíjate en dos palabras', 'Fíjate en dos palabras'],
    ['Pista 2: ¿qué otras causas podrían explicar…?', '¿Qué otras causas podrían explicar…?'],
    ['Pista 2: ¡ojo con las palabras absolutas!', '¡Ojo con las palabras absolutas!'],
    ['Pista 1: “única” es una palabra absoluta', '“Única” es una palabra absoluta'],
    ['sin prefijo', 'Sin prefijo'],
    ['Pista 1: 3 datos', '3 datos'],
  ])('%s → %s', (entrada, salida) => {
    expect(sinPrefijo(entrada)).toBe(salida);
  });
});
