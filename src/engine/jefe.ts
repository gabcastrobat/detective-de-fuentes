/**
 * Interrogatorio final (jefe de nivel, SPEC §3 y §4). Funciones puras.
 */
import type { Expediente, Item } from '../data/schema';
import { nextItem, type EstadoAdaptativo, type Rng } from './adaptive';

export const CASOS_PARA_JEFE = 8; // cada 8 casos se habilita el interrogatorio
export const PREGUNTAS_JEFE = 5;
export const SEGUNDOS_POR_PREGUNTA = 90;
export const ACIERTOS_PARA_APROBAR = 4; // de 5

/**
 * Elige las preguntas del interrogatorio con el mismo motor adaptativo (nivel de cada
 * división, sin repetir dentro del interrogatorio). Si el banco tiene menos ítems, devuelve menos.
 */
export function itemsJefe(estado: EstadoAdaptativo, banco: Item[], { ahora = Date.now(), rng = Math.random as Rng } = {}): Item[] {
  const elegidos: Item[] = [];
  for (let k = 0; k < PREGUNTAS_JEFE; k++) {
    const sel = nextItem({ ...estado, sesionRespondidos: [...estado.sesionRespondidos, ...elegidos.map((i) => i.id)] }, banco, { ahora, rng });
    if (!sel || elegidos.some((i) => i.id === sel.item.id)) break;
    elegidos.push(sel.item);
  }
  return elegidos;
}

/** 4 de 5; si el banco solo permitió menos preguntas, el mismo 80 %. */
export function aciertosParaAprobar(total: number): number {
  return total >= PREGUNTAS_JEFE ? ACIERTOS_PARA_APROBAR : Math.ceil(total * 0.8);
}

/** Siguiente expediente bloqueado, en el orden definido en expedientes.json. */
export function siguienteExpediente(expedientes: Expediente[], desbloqueados: string[]): Expediente | null {
  return [...expedientes].sort((a, b) => a.orden - b.orden).find((e) => !desbloqueados.includes(e.id)) ?? null;
}
