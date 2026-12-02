/**
 * Carga y valida el banco de preguntas. Agregar preguntas = editar los JSON;
 * cualquier archivo nuevo en src/data/items/*.json se incluye automáticamente.
 */
import expedientesJson from './expedientes.json';
import { validarBanco, type Expediente, type Item, type ErrorValidacion } from './schema';

const modulos = import.meta.glob<unknown[]>('./items/*.json', { eager: true, import: 'default' });

export const expedientes: Expediente[] = [...(expedientesJson as Expediente[])].sort((a, b) => a.orden - b.orden);

const resultado = validarBanco(Object.values(modulos).flat(), expedientes);

export const banco: Item[] = resultado.validos;
export const erroresBanco: ErrorValidacion[] = resultado.errores;

if (erroresBanco.length > 0) {
  console.warn(`[banco] ${erroresBanco.length} error(es); los ítems afectados no se usarán:`, erroresBanco);
}
