/** Utilidades de texto para las pantallas. */

/**
 * Quita el prefijo "Pista N:" y pone en mayúscula la primera letra, aunque vaya
 * después de signos de apertura: "Pista 2: ¿qué…" → "¿Qué…".
 */
export const sinPrefijo = (p: string): string =>
  p
    .replace(/^Pista \d+:\s*/i, '')
    .replace(/^([¿¡"“'(\s]*)(\p{L})/u, (_, signos: string, letra: string) => signos + letra.toUpperCase());
