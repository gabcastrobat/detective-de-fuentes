/**
 * Registro de investigación (SPEC §7.3 y §9). Todo se guarda al instante en IndexedDB.
 *
 * El reducer del juego produce las operaciones (`OpRegistro`) y GameContext las pasa a
 * `guardarOps`. Para eventos que nazcan fuera del reducer existe `logEvent`.
 */
import type { EventoRegistro } from '../data/schema';
import { aplicarOps, borrarConfig, escribirConfig, leerConfig, type OpRegistro } from './db';

const CLAVE_SESION_ABIERTA = 'sesion_abierta';

interface SesionAbierta {
  codigo: string;
  sesionId: string;
  ts: number; // último evento registrado
}

/** Guarda las operaciones en orden y recuerda qué sesión quedó abierta. */
export async function guardarOps(ops: OpRegistro[]): Promise<void> {
  await aplicarOps(ops);
  const ultimo = [...ops].reverse().find((o) => o.op === 'nuevo');
  if (!ultimo || ultimo.op !== 'nuevo') return;
  const e = ultimo.evento;
  if (e.evento === 'fin_sesion') await borrarConfig(CLAVE_SESION_ABIERTA);
  else await escribirConfig(CLAVE_SESION_ABIERTA, { codigo: e.codigo, sesionId: e.sesionId, ts: e.ts } satisfies SesionAbierta);
}

/** Registra un evento suelto. */
export async function logEvent(evento: EventoRegistro): Promise<void> {
  await guardarOps([{ clave: evento.id, op: 'nuevo', evento }]);
}

/**
 * Si la última sesión no se cerró con "Cerrar sesión" (lo normal: el estudiante cierra la
 * app o el celular la mata), registra su `fin_sesion` con la hora de su último evento.
 */
export async function cerrarSesionPendiente(): Promise<EventoRegistro | null> {
  const s = await leerConfig<SesionAbierta>(CLAVE_SESION_ABIERTA);
  if (!s) return null;
  const evento: EventoRegistro = {
    id: `${s.sesionId}-fin`,
    ts: s.ts,
    codigo: s.codigo,
    sesionId: s.sesionId,
    evento: 'fin_sesion',
    detalle: 'sin_cierre_explicito',
  };
  await aplicarOps([{ clave: evento.id, op: 'nuevo', evento }]);
  await borrarConfig(CLAVE_SESION_ABIERTA);
  return evento;
}
