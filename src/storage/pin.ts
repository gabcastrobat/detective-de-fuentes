/**
 * PIN simple del docente (SPEC §8.9). Se guarda solo su hash en IndexedDB.
 * Es una barrera para que los estudiantes no entren al panel ni vean las respuestas,
 * no un sistema de seguridad fuerte: los datos ya están en el dispositivo.
 */
import { escribirConfig, leerConfig } from './db';

const CLAVE_PIN = 'pin_docente';
const CLAVE_SESION = 'ddf:docente-desbloqueado';
export const PIN_REGEX = /^\d{4,8}$/;

export async function hashPin(pin: string): Promise<string> {
  const datos = new TextEncoder().encode(`detective-de-fuentes:${pin}`);
  if (globalThis.crypto?.subtle) {
    const h = await crypto.subtle.digest('SHA-256', datos);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Respaldo sin crypto.subtle (http sin TLS): FNV-1a de 32 bits.
  let h = 0x811c9dc5;
  for (const b of datos) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return `fnv-${h.toString(16)}`;
}

export async function hayPin(): Promise<boolean> {
  return !!(await leerConfig<string>(CLAVE_PIN));
}

export async function crearPin(pin: string): Promise<void> {
  if (!PIN_REGEX.test(pin)) throw new Error('El PIN debe tener entre 4 y 8 dígitos.');
  await escribirConfig(CLAVE_PIN, await hashPin(pin));
}

export async function verificarPin(pin: string): Promise<boolean> {
  const guardado = await leerConfig<string>(CLAVE_PIN);
  return !!guardado && guardado === (await hashPin(pin));
}

// El desbloqueo dura hasta cerrar la pestaña.
export const estaDesbloqueado = () => sessionStorage.getItem(CLAVE_SESION) === '1';
export const marcarDesbloqueado = () => sessionStorage.setItem(CLAVE_SESION, '1');
export const bloquear = () => sessionStorage.removeItem(CLAVE_SESION);
