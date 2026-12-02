/**
 * Puntaje (SPEC §4): XP, rachas y rangos. Funciones puras.
 */
import { RANGOS, type Dificultad, type Rango } from '../data/schema';

export const XP_BASE_CORRECTA = 10;
export const XP_INCORRECTA_CON_EXPLICACION = 2;
export const MULTIPLICADOR_DIFICULTAD: Record<Dificultad, number> = { 1: 1, 2: 1.5, 3: 2, 4: 3 };

/** Bonos de racha: +5 al llegar a 3 seguidas; +15 al llegar a 5 (y a 10, 15, …). */
export const BONO_RACHA_3 = 5;
export const BONO_RACHA_5 = 15;

export const UMBRALES_RANGO: Record<Rango, number> = {
  Cadete: 0,
  Agente: 200,
  Inspector: 600,
  Detective: 1200,
  'Detective Jefe': 2000,
};

export interface EntradaPuntaje {
  dificultad: Dificultad;
  correcta: boolean;
  pistasUsadas: number; // 0, 1 o 2
  abrioExplicacion: boolean;
  rachaAntes: number; // correctas seguidas antes de esta respuesta
}

export interface Puntaje {
  xpBase: number; // XP de la respuesta, ya con pistas aplicadas
  bonoRacha: number;
  total: number;
  rachaDespues: number;
}

/**
 * - Correcta: 10 × multiplicador de dificultad; cada pista usada lo reduce a la mitad.
 * - Incorrecta: 2 XP solo si el estudiante abrió la explicación.
 * - Racha: se reinicia al fallar.
 */
export function calcularPuntaje({ dificultad, correcta, pistasUsadas, abrioExplicacion, rachaAntes }: EntradaPuntaje): Puntaje {
  if (!correcta) {
    const xpBase = abrioExplicacion ? XP_INCORRECTA_CON_EXPLICACION : 0;
    return { xpBase, bonoRacha: 0, total: xpBase, rachaDespues: 0 };
  }
  const pistas = Math.max(0, Math.min(2, pistasUsadas));
  const xpBase = Math.round((XP_BASE_CORRECTA * MULTIPLICADOR_DIFICULTAD[dificultad]) / 2 ** pistas);
  const rachaDespues = rachaAntes + 1;
  const bonoRacha = bonoPorRacha(rachaDespues);
  return { xpBase, bonoRacha, total: xpBase + bonoRacha, rachaDespues };
}

export function bonoPorRacha(racha: number): number {
  if (racha === 3) return BONO_RACHA_3;
  if (racha > 0 && racha % 5 === 0) return BONO_RACHA_5;
  return 0;
}

export function rangoPara(xp: number): Rango {
  let rango: Rango = RANGOS[0];
  for (const r of RANGOS) if (xp >= UMBRALES_RANGO[r]) rango = r;
  return rango;
}

export interface ProgresoRango {
  rango: Rango;
  siguiente: Rango | null; // null en el rango máximo
  xpEnRango: number; // XP ganado desde que entró al rango actual
  xpParaSiguiente: number | null; // XP que faltan para el siguiente rango
  fraccion: number; // 0–1, para la barra de XP
}

export function progresoRango(xp: number): ProgresoRango {
  const rango = rangoPara(xp);
  const indice = RANGOS.indexOf(rango);
  const siguiente = RANGOS[indice + 1] ?? null;
  const desde = UMBRALES_RANGO[rango];
  const xpEnRango = xp - desde;
  if (!siguiente) return { rango, siguiente, xpEnRango, xpParaSiguiente: null, fraccion: 1 };
  const tramo = UMBRALES_RANGO[siguiente] - desde;
  return { rango, siguiente, xpEnRango, xpParaSiguiente: UMBRALES_RANGO[siguiente] - xp, fraccion: xpEnRango / tramo };
}

/** true si pasar de xpAntes a xpDespues cruza un umbral de rango. */
export function subioDeRango(xpAntes: number, xpDespues: number): boolean {
  return rangoPara(xpAntes) !== rangoPara(xpDespues);
}
