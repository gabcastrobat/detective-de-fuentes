import type { Competencia, Dificultad, Item, TipoFuente } from '../../data/schema';
import type { Rng } from '../adaptive';

/** Ítem mínimo para pruebas del motor (el motor solo mira id, competencia, dificultad y expediente). */
export function item(competencia: Competencia, dificultad: Dificultad, n = 1, expediente = 'exp-a', tipo: TipoFuente = 'texto'): Item {
  return {
    id: `${competencia}-D${dificultad}-${String(n).padStart(3, '0')}`,
    competencia,
    dificultad,
    expediente,
    estandarMEN: '',
    fuente: { tipo, titulo: 't', contenido: 'c', datos: null, imagen: null, referencia: '' },
    enunciado: 'e',
    opciones: [],
    correcta: 'A',
    explicacion: 'x',
    pistas: ['p1', 'p2'],
    validadoPorDocente: false,
  };
}

/** Banco completo: `n` ítems por cada competencia × dificultad 1–4. */
export function bancoCompleto(n = 2): Item[] {
  const out: Item[] = [];
  for (const c of ['PS', 'IAP', 'PRS'] as const)
    for (const d of [1, 2, 3, 4] as const) for (let k = 1; k <= n; k++) out.push(item(c, d, k));
  return out;
}

/** RNG que nunca activa la variación del 30 % y elige el último candidato. */
export const sinVariar: Rng = () => 0.99;

/** RNG que devuelve los valores dados en orden y luego 0.99. */
export function secuencia(...valores: number[]): Rng {
  let i = 0;
  return () => (i < valores.length ? valores[i++] : 0.99);
}

export const DIA = 24 * 60 * 60 * 1000;
export const AHORA = Date.UTC(2026, 11, 2, 15, 0, 0); // 2 dic 2026, 10:00 en Colombia
