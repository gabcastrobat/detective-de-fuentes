/** Escala del eje Y para GraficaSVG (separada para poder probarla). */
export const MAX_DIVISIONES_Y = 5;

/** Paso "redondo" (1, 2, 2,5 o 5 × 10ⁿ) mayor o igual a v. */
function pasoBonito(v: number): number {
  const exp = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= v) return m * exp;
  return 10 * exp;
}

/** Eje Y con marcas redondas: 13,1 → 0, 5, 10, 15; 150 → 0, 50, 100, 150. */
export function ejeBonito(maximo: number): { tope: number; paso: number; divisiones: number } {
  if (!(maximo > 0)) return { tope: 1, paso: 0.25, divisiones: 4 };
  const paso = pasoBonito(maximo / MAX_DIVISIONES_Y);
  const divisiones = Math.max(1, Math.ceil(maximo / paso - 1e-9));
  return { tope: paso * divisiones, paso, divisiones };
}
