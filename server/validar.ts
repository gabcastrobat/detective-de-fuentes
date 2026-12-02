/**
 * Validación de lo que llega de los dispositivos. Solo se guardan los campos de SPEC §7.3
 * (y los de contexto); cualquier otro campo se descarta.
 */
import { CODIGO_REGEX, TIPOS_EVENTO, type Estudiante, type EventoRegistro, type TipoEvento } from '../src/data/schema';

const CAMPOS_EVENTO = [
  'id', 'ts', 'codigo', 'sesionId', 'evento', 'itemId', 'competencia', 'dificultad', 'respuesta', 'correcta',
  'tiempoMs', 'pistasUsadas', 'abrioExplicacion', 'nivelAntes', 'nivelDespues', 'xpGanado', 'modo', 'motivo', 'detalle',
] as const satisfies readonly (keyof EventoRegistro)[];

const MAX_TEXTO = 2000;
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function validarEvento(raw: unknown): { ok: true; evento: EventoRegistro } | { ok: false; id: string; motivo: string } {
  if (!esObjeto(raw)) return { ok: false, id: '?', motivo: 'no es un objeto' };
  const id = typeof raw.id === 'string' ? raw.id : '?';
  if (!/^[\w:.-]{1,120}$/.test(id)) return { ok: false, id, motivo: 'id inválido' };
  if (typeof raw.codigo !== 'string' || !CODIGO_REGEX.test(raw.codigo)) return { ok: false, id, motivo: 'código inválido' };
  if (typeof raw.sesionId !== 'string' || raw.sesionId.length > 80) return { ok: false, id, motivo: 'sesionId inválido' };
  if (typeof raw.ts !== 'number' || !Number.isFinite(raw.ts)) return { ok: false, id, motivo: 'ts inválido' };
  if (!TIPOS_EVENTO.includes(raw.evento as TipoEvento)) return { ok: false, id, motivo: 'tipo de evento desconocido' };

  const evento: Record<string, unknown> = {};
  for (const campo of CAMPOS_EVENTO) {
    const v = raw[campo];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && v.length > MAX_TEXTO) return { ok: false, id, motivo: `${campo} demasiado largo` };
    if (!['string', 'number', 'boolean'].includes(typeof v)) return { ok: false, id, motivo: `${campo} con tipo inválido` };
    evento[campo] = v;
  }
  return { ok: true, evento: evento as unknown as EventoRegistro };
}

export function validarEstudiante(raw: unknown): Estudiante | null {
  if (!esObjeto(raw) || typeof raw.codigo !== 'string' || !CODIGO_REGEX.test(raw.codigo)) return null;
  if (typeof raw.alias !== 'string' || raw.alias.length > 60) return null;
  if (JSON.stringify(raw).length > 500_000) return null;
  return raw as unknown as Estudiante;
}
