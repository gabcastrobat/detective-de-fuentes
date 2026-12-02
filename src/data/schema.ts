/**
 * Tipos del dominio y validador del banco de preguntas (SPEC §7).
 * El banco se valida al cargar: un ítem mal formado NO entra al juego.
 */
import type { RachaNivel } from '../engine/adaptive';
import type { EstadisticasInsignias } from '../engine/badges';

// ── Competencias y dificultad ─────────────────────────────────────────────
export const COMPETENCIAS = ['PS', 'IAP', 'PRS'] as const;
export type Competencia = (typeof COMPETENCIAS)[number];

export const DIFICULTADES = [1, 2, 3, 4] as const;
export type Dificultad = (typeof DIFICULTADES)[number];
export type Nivel = Dificultad; // nivel por competencia 1–4 (alineado con ICFES)

export const DIVISIONES: Record<Competencia, { nombre: string; descripcion: string }> = {
  PS: { nombre: 'División Archivo', descripcion: 'Pensamiento social' },
  IAP: { nombre: 'División Testigos', descripcion: 'Interpretación y análisis de perspectivas' },
  PRS: { nombre: 'División Conexiones', descripcion: 'Pensamiento reflexivo y sistémico' },
};

// ── Fuentes ───────────────────────────────────────────────────────────────
export const TIPOS_FUENTE = ['grafica', 'tabla', 'texto', 'testimonios', 'imagen', 'linea_tiempo'] as const;
export type TipoFuente = (typeof TIPOS_FUENTE)[number];

export interface SerieGrafica {
  nombre: string;
  valores: number[];
}
export interface DatosGrafica {
  forma: 'barras' | 'lineas';
  etiquetas: string[]; // eje X
  series: SerieGrafica[];
  unidad?: string;
}
export interface DatosTabla {
  columnas: string[];
  filas: (string | number)[][];
}
export interface Testimonio {
  actor: string;
  cita: string;
}
export interface EventoLinea {
  fecha: string;
  evento: string;
}

/** `datos` depende de `tipo`; el validador revisa la forma correcta para cada uno. */
export type DatosFuente = DatosGrafica | DatosTabla | Testimonio[] | EventoLinea[] | null;

export interface Fuente {
  tipo: TipoFuente;
  titulo: string;
  contenido: string | null;
  datos: DatosFuente;
  imagen: string | null; // ruta en /img/fuentes/*.webp
  referencia: string;
}

// ── Ítem ──────────────────────────────────────────────────────────────────
export const IDS_OPCION = ['A', 'B', 'C', 'D'] as const;
export type IdOpcion = (typeof IDS_OPCION)[number];

export interface Opcion {
  id: IdOpcion;
  texto: string;
  porQueNo: string | null; // null SOLO en la correcta
}

export interface Item {
  id: string;
  competencia: Competencia;
  dificultad: Dificultad;
  expediente: string;
  estandarMEN: string;
  fuente: Fuente;
  enunciado: string;
  opciones: Opcion[];
  correcta: IdOpcion;
  explicacion: string;
  pistas: [string, string];
  validadoPorDocente: boolean;
}

export interface Expediente {
  id: string;
  titulo: string;
  descripcion: string;
  orden: number;
  desbloqueadoAlInicio: boolean;
}

// ── Estudiante (SPEC §7.2) ───────────────────────────────────────────────
export interface IntentoItem {
  ts: number;
  correcta: boolean;
}

export const RANGOS = ['Cadete', 'Agente', 'Inspector', 'Detective', 'Detective Jefe'] as const;
export type Rango = (typeof RANGOS)[number];

/** Campos de SPEC §7.2 + lo que el motor necesita para continuar entre sesiones. */
export interface Estudiante {
  codigo: string;
  alias: string;
  avatar: string;
  grupo: string;
  niveles: Record<Competencia, Nivel>;
  xp: number;
  rango: Rango;
  racha: number; // correctas seguidas (para bonos de XP)
  insignias: string[];
  expedientesDesbloqueados: string[];
  historial: Record<string, IntentoItem[]>;
  diagnosticoCompleto: boolean;
  rachasNivel: Record<Competencia, RachaNivel>; // aciertos/fallos seguidos para subir/bajar nivel
  estadisticas: EstadisticasInsignias;
  creadoTs: number;
  casosDesdeJefe: number; // casos normales desde el último interrogatorio aprobado
}

/** Código anónimo que entrega el docente: PREFIJO-GRUPO-NN (p. ej. IEPLT-11A-07). */
export const CODIGO_REGEX = /^[A-Z0-9]{2,12}-[A-Z0-9]{1,6}-[0-9]{1,3}$/;

// ── Evento de registro (SPEC §7.3) ───────────────────────────────────────
export const TIPOS_EVENTO = [
  'inicio_sesion',
  'fin_sesion',
  'diagnostico_inicio',
  'diagnostico_fin',
  'respuesta',
  'pista',
  'ver_explicacion',
  'subida_nivel',
  'bajada_nivel',
  'insignia',
  'jefe_inicio',
  'jefe_fin',
  'desbloqueo_expediente',
] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

/** Campos de SPEC §7.3 + `id` (único, para no duplicar al reescribir o sincronizar) y contexto extra. */
export interface EventoRegistro {
  id: string; // `${sesionId}-${n}`
  ts: number;
  codigo: string;
  sesionId: string;
  evento: TipoEvento;
  itemId?: string;
  competencia?: Competencia;
  dificultad?: Dificultad;
  respuesta?: IdOpcion;
  correcta?: boolean;
  tiempoMs?: number;
  pistasUsadas?: number;
  abrioExplicacion?: boolean;
  nivelAntes?: Nivel;
  nivelDespues?: Nivel;
  xpGanado?: number;
  modo?: 'normal' | 'diagnostico' | 'jefe';
  motivo?: string; // por qué el motor eligió el ítem (nuevo, repaso, …)
  detalle?: string;
}

// ══════════════════════════════════════════════════════════════════════════
// Validador
// ══════════════════════════════════════════════════════════════════════════

export interface ErrorValidacion {
  itemId: string; // id del ítem, o "#<índice>" si no tiene id
  campo: string;
  mensaje: string;
}

export interface ResultadoValidacion {
  validos: Item[];
  errores: ErrorValidacion[];
}

const ID_REGEX = /^(PS|IAP|PRS)-D[1-4]-\d{3}$/;
const MAX_PALABRAS_TEXTO = 120;

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const esTextoNoVacio = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const contarPalabras = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Valida un ítem suelto. Devuelve la lista de errores (vacía = válido). */
export function validarItem(raw: unknown, expedientesValidos?: Set<string>, indice = 0): ErrorValidacion[] {
  const errores: ErrorValidacion[] = [];
  if (!esObjeto(raw)) {
    return [{ itemId: `#${indice}`, campo: '(raíz)', mensaje: 'El ítem debe ser un objeto JSON.' }];
  }
  const id = esTextoNoVacio(raw.id) ? raw.id : `#${indice}`;
  const err = (campo: string, mensaje: string) => errores.push({ itemId: id, campo, mensaje });

  // id
  if (!esTextoNoVacio(raw.id)) err('id', 'Falta el id.');
  else if (!ID_REGEX.test(raw.id)) err('id', 'El id debe tener la forma COMPETENCIA-D<n>-NNN, p. ej. PS-D2-001.');

  // competencia y dificultad
  if (!COMPETENCIAS.includes(raw.competencia as Competencia))
    err('competencia', `Debe ser una de: ${COMPETENCIAS.join(', ')}.`);
  if (!DIFICULTADES.includes(raw.dificultad as Dificultad)) err('dificultad', 'Debe ser 1, 2, 3 o 4.');
  if (esTextoNoVacio(raw.id) && ID_REGEX.test(raw.id)) {
    const [comp, dif] = raw.id.split('-');
    if (comp !== raw.competencia) err('id', `El prefijo del id (${comp}) no coincide con la competencia.`);
    if (dif !== `D${raw.dificultad}`) err('id', `El id dice ${dif} pero la dificultad es ${String(raw.dificultad)}.`);
  }

  // expediente
  if (!esTextoNoVacio(raw.expediente)) err('expediente', 'Falta el expediente.');
  else if (expedientesValidos && !expedientesValidos.has(raw.expediente))
    err('expediente', `El expediente "${raw.expediente}" no existe en expedientes.json.`);

  if (typeof raw.estandarMEN !== 'string') err('estandarMEN', 'Debe ser texto (puede estar vacío mientras el equipo lo completa).');

  // fuente
  validarFuente(raw.fuente, err);

  // enunciado, explicación
  if (!esTextoNoVacio(raw.enunciado)) err('enunciado', 'Falta el enunciado.');
  if (!esTextoNoVacio(raw.explicacion)) err('explicacion', 'Falta la explicación de la respuesta correcta.');

  // opciones + correcta
  if (!IDS_OPCION.includes(raw.correcta as IdOpcion)) err('correcta', 'Debe ser A, B, C o D.');
  if (!Array.isArray(raw.opciones) || raw.opciones.length !== 4) {
    err('opciones', 'Debe haber exactamente 4 opciones.');
  } else {
    const vistos = new Set<string>();
    raw.opciones.forEach((op: unknown, i: number) => {
      const c = `opciones[${i}]`;
      if (!esObjeto(op)) return err(c, 'Cada opción debe ser un objeto.');
      if (!IDS_OPCION.includes(op.id as IdOpcion)) err(`${c}.id`, 'Debe ser A, B, C o D.');
      else if (vistos.has(op.id as string)) err(`${c}.id`, `La opción ${String(op.id)} está repetida.`);
      vistos.add(op.id as string);
      if (!esTextoNoVacio(op.texto)) err(`${c}.texto`, 'Falta el texto de la opción.');
      const esCorrecta = op.id === raw.correcta;
      if (esCorrecta && op.porQueNo !== null) err(`${c}.porQueNo`, 'La opción correcta debe tener porQueNo = null.');
      if (!esCorrecta && !esTextoNoVacio(op.porQueNo))
        err(`${c}.porQueNo`, 'Toda opción incorrecta necesita su porQueNo (retroalimentación obligatoria).');
    });
  }

  // pistas
  if (!Array.isArray(raw.pistas) || raw.pistas.length !== 2 || !raw.pistas.every(esTextoNoVacio))
    err('pistas', 'Debe haber exactamente 2 pistas con texto.');

  if (typeof raw.validadoPorDocente !== 'boolean') err('validadoPorDocente', 'Debe ser true o false.');

  return errores;
}

function validarFuente(f: unknown, err: (campo: string, mensaje: string) => void) {
  if (!esObjeto(f)) return err('fuente', 'Falta la fuente.');
  if (!TIPOS_FUENTE.includes(f.tipo as TipoFuente))
    return err('fuente.tipo', `Debe ser uno de: ${TIPOS_FUENTE.join(', ')}.`);
  if (!esTextoNoVacio(f.titulo)) err('fuente.titulo', 'Falta el título de la fuente.');
  if (typeof f.referencia !== 'string') err('fuente.referencia', 'Falta la referencia (puede ser "Elaboración propia...").');
  if (f.contenido !== null && typeof f.contenido !== 'string') err('fuente.contenido', 'Debe ser texto o null.');
  if (f.imagen !== null && typeof f.imagen !== 'string') err('fuente.imagen', 'Debe ser una ruta o null.');
  const d = f.datos;

  switch (f.tipo as TipoFuente) {
    case 'texto':
      if (!esTextoNoVacio(f.contenido)) err('fuente.contenido', 'Una fuente de tipo texto necesita contenido.');
      else if (contarPalabras(f.contenido) > MAX_PALABRAS_TEXTO)
        err('fuente.contenido', `El texto supera ${MAX_PALABRAS_TEXTO} palabras (${contarPalabras(f.contenido)}).`);
      break;
    case 'tabla':
      if (!esObjeto(d) || !Array.isArray(d.columnas) || !Array.isArray(d.filas) || d.columnas.length === 0)
        err('fuente.datos', 'Una tabla necesita datos.columnas y datos.filas.');
      else if (!d.filas.every((fila) => Array.isArray(fila) && fila.length === (d.columnas as unknown[]).length))
        err('fuente.datos', 'Cada fila debe tener tantas celdas como columnas.');
      break;
    case 'grafica':
      if (
        !esObjeto(d) ||
        (d.forma !== 'barras' && d.forma !== 'lineas') ||
        !Array.isArray(d.etiquetas) ||
        !Array.isArray(d.series) ||
        d.series.length === 0
      )
        err('fuente.datos', 'Una gráfica necesita datos.forma ("barras"|"lineas"), datos.etiquetas y datos.series.');
      else if (
        !d.series.every(
          (s) =>
            esObjeto(s) &&
            esTextoNoVacio(s.nombre) &&
            Array.isArray(s.valores) &&
            s.valores.length === (d.etiquetas as unknown[]).length &&
            s.valores.every((v) => typeof v === 'number' && Number.isFinite(v)),
        )
      )
        err('fuente.datos', 'Cada serie necesita nombre y un valor numérico por cada etiqueta.');
      break;
    case 'testimonios':
      if (!Array.isArray(d) || d.length < 2 || d.length > 4)
        err('fuente.datos', 'Los testimonios deben ser entre 2 y 4.');
      else if (!d.every((t) => esObjeto(t) && esTextoNoVacio(t.actor) && esTextoNoVacio(t.cita)))
        err('fuente.datos', 'Cada testimonio necesita actor y cita.');
      break;
    case 'linea_tiempo':
      if (!Array.isArray(d) || d.length < 2) err('fuente.datos', 'La línea de tiempo necesita al menos 2 eventos.');
      else if (!d.every((e) => esObjeto(e) && esTextoNoVacio(e.fecha) && esTextoNoVacio(e.evento)))
        err('fuente.datos', 'Cada evento necesita fecha y evento.');
      break;
    case 'imagen':
      if (!esTextoNoVacio(f.imagen)) err('fuente.imagen', 'Una fuente de tipo imagen necesita la ruta de la imagen.');
      else if (!/\.webp$/i.test(f.imagen)) err('fuente.imagen', 'La imagen debe estar en formato WebP.');
      break;
  }
}

/**
 * Valida el banco completo. Los ítems inválidos se descartan (y se reportan);
 * los ids duplicados también son error.
 */
export function validarBanco(raw: unknown[], expedientes?: Expediente[]): ResultadoValidacion {
  const expIds = expedientes ? new Set(expedientes.map((e) => e.id)) : undefined;
  const validos: Item[] = [];
  const errores: ErrorValidacion[] = [];
  const ids = new Set<string>();

  raw.forEach((item, i) => {
    const errs = validarItem(item, expIds, i);
    const id = esObjeto(item) && typeof item.id === 'string' ? item.id : null;
    if (id && ids.has(id)) errs.push({ itemId: id, campo: 'id', mensaje: 'Id duplicado en el banco.' });
    if (id) ids.add(id);
    if (errs.length) errores.push(...errs);
    else validos.push(item as unknown as Item);
  });

  return { validos, errores };
}
