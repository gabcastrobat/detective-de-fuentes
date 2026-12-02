/**
 * Motor adaptativo (SPEC §5). Solo funciones puras: el azar y la hora actual
 * entran como parámetros para que las pruebas sean deterministas.
 */
import { COMPETENCIAS, type Competencia, type Dificultad, type IntentoItem, type Item, type Nivel } from '../data/schema';

export const PROB_VARIAR_COMPETENCIA = 0.3;
export const DIAS_PARA_REPASO = 3;
export const ACIERTOS_PARA_SUBIR = 3;
export const FALLOS_PARA_BAJAR = 2;
const MS_DIA = 24 * 60 * 60 * 1000;

export type Rng = () => number; // como Math.random: [0, 1)

export interface RachaNivel {
  aciertos: number; // aciertos seguidos en (o por encima de) su nivel actual
  fallos: number; // fallos seguidos
}

export interface EstadoAdaptativo {
  niveles: Record<Competencia, Nivel>;
  historial: Record<string, IntentoItem[]>; // todas las sesiones
  rachas: Record<Competencia, RachaNivel>;
  sesionRespondidos: string[]; // ids respondidos en la sesión actual, en orden
  expedientesPermitidos?: string[]; // undefined = todos
}

export type MotivoSeleccion =
  | 'nuevo' // ítem nunca respondido, en la dificultad objetivo
  | 'repaso' // fallado hace más de 3 días
  | 'dificultad_menor' // se agotó la dificultad objetivo y se bajó
  | 'otra_competencia' // se agotó la competencia elegida
  | 'cualquiera_disponible' // ninguna regla encontró nada; ítem no visto en la sesión
  | 'repetido'; // todo el banco ya salió en esta sesión

export interface Seleccion {
  item: Item;
  competencia: Competencia;
  dificultadObjetivo: Dificultad;
  motivo: MotivoSeleccion;
}

export interface ResultadoRespuesta {
  itemId: string;
  competencia: Competencia;
  dificultad: Dificultad;
  correcta: boolean;
  ts: number;
}

export interface ResultadoNivel {
  estado: EstadoAdaptativo;
  nivelAntes: Nivel;
  nivelDespues: Nivel;
  cambio: 'subida' | 'bajada' | null;
}

// ── Utilidades ────────────────────────────────────────────────────────────
const elegir = <T>(lista: T[], rng: Rng): T => lista[Math.min(lista.length - 1, Math.floor(rng() * lista.length))];
const limitarNivel = (n: number): Nivel => Math.max(1, Math.min(4, n)) as Nivel;

export function estadoInicial(niveles?: Partial<Record<Competencia, Nivel>>): EstadoAdaptativo {
  return {
    niveles: { PS: 1, IAP: 1, PRS: 1, ...niveles },
    historial: {},
    rachas: { PS: { aciertos: 0, fallos: 0 }, IAP: { aciertos: 0, fallos: 0 }, PRS: { aciertos: 0, fallos: 0 } },
    sesionRespondidos: [],
  };
}

/** Empieza una sesión nueva: conserva niveles e historial, vacía lo de la sesión. */
export function nuevaSesion(estado: EstadoAdaptativo): EstadoAdaptativo {
  return { ...estado, sesionRespondidos: [] };
}

// ══════════════════════════════════════════════════════════════════════════
// §5.2  Selección del siguiente caso
// ══════════════════════════════════════════════════════════════════════════

/**
 * Elige el siguiente caso. Devuelve null solo si no hay ningún ítem disponible
 * (banco vacío o expedientes sin ítems).
 */
export function nextItem(
  estado: EstadoAdaptativo,
  banco: Item[],
  { ahora = Date.now(), rng = Math.random }: { ahora?: number; rng?: Rng } = {},
): Seleccion | null {
  const permitidos = estado.expedientesPermitidos;
  const pool = permitidos ? banco.filter((i) => permitidos.includes(i.expediente)) : banco;
  if (pool.length === 0) return null;

  const enSesion = new Set(estado.sesionRespondidos);
  const disponibles = pool.filter((i) => !enSesion.has(i.id));

  // 1. Orden de competencias: menor nivel primero; empate → la menos jugada en la sesión.
  const jugadas = contarJugadasSesion(estado.sesionRespondidos, banco);
  const orden = [...COMPETENCIAS].sort(
    (a, b) => estado.niveles[a] - estado.niveles[b] || jugadas[a] - jugadas[b],
  );
  // Con 30 % de probabilidad, variar: otra competencia al azar va primero.
  if (rng() < PROB_VARIAR_COMPETENCIA) {
    const otra = elegir(orden.slice(1), rng);
    orden.splice(orden.indexOf(otra), 1);
    orden.unshift(otra);
  }

  // 2–3. Para cada competencia en orden: dificultad objetivo = nivel; nuevo → repaso → bajar.
  for (const [posicion, comp] of orden.entries()) {
    const objetivo = estado.niveles[comp] as Dificultad;
    for (let d = objetivo; d >= 1; d--) {
      const candidatos = disponibles.filter((i) => i.competencia === comp && i.dificultad === d);
      const nuevos = candidatos.filter((i) => !estado.historial[i.id]?.length);
      const repasos = candidatos.filter((i) => esRepaso(estado.historial[i.id], ahora));
      const elegidos = nuevos.length ? nuevos : repasos;
      if (elegidos.length) {
        const motivo: MotivoSeleccion =
          posicion > 0
            ? 'otra_competencia'
            : d < objetivo
              ? 'dificultad_menor'
              : nuevos.length
                ? 'nuevo'
                : 'repaso';
        return { item: elegir(elegidos, rng), competencia: comp, dificultadObjetivo: objetivo, motivo };
      }
    }
  }

  // Ninguna regla encontró ítem. Cualquier ítem no visto en la sesión, lo más
  // cerca posible de la competencia y dificultad preferidas.
  const comp = orden[0];
  const objetivo = estado.niveles[comp] as Dificultad;
  if (disponibles.length) {
    const distancia = (i: Item) => (i.competencia === comp ? 0 : 10) + Math.abs(i.dificultad - objetivo);
    const mejor = Math.min(...disponibles.map(distancia));
    const item = elegir(disponibles.filter((i) => distancia(i) === mejor), rng);
    return { item, competencia: item.competencia, dificultadObjetivo: objetivo, motivo: 'cualquiera_disponible' };
  }

  // Todo el banco ya salió en esta sesión: repetir el visto hace más tiempo (nunca el último).
  const ultimo = estado.sesionRespondidos[estado.sesionRespondidos.length - 1];
  const posicionEnSesion = (i: Item) => estado.sesionRespondidos.lastIndexOf(i.id);
  const repetibles = pool.filter((i) => i.id !== ultimo || pool.length === 1);
  const item = repetibles.reduce((a, b) => (posicionEnSesion(b) < posicionEnSesion(a) ? b : a));
  return { item, competencia: item.competencia, dificultadObjetivo: objetivo, motivo: 'repetido' };
}

/** Repaso = el último intento fue fallido y ocurrió hace más de 3 días. */
function esRepaso(intentos: IntentoItem[] | undefined, ahora: number): boolean {
  if (!intentos?.length) return false;
  const ultimo = intentos[intentos.length - 1];
  return !ultimo.correcta && ahora - ultimo.ts > DIAS_PARA_REPASO * MS_DIA;
}

function contarJugadasSesion(ids: string[], banco: Item[]): Record<Competencia, number> {
  const porId = new Map(banco.map((i) => [i.id, i.competencia]));
  const cuenta: Record<Competencia, number> = { PS: 0, IAP: 0, PRS: 0 };
  for (const id of ids) {
    const c = porId.get(id);
    if (c) cuenta[c]++;
  }
  return cuenta;
}

// ══════════════════════════════════════════════════════════════════════════
// §5.3  Ajuste de nivel
// ══════════════════════════════════════════════════════════════════════════

/**
 * Registra una respuesta (historial + sesión) y ajusta el nivel:
 * - 3 aciertos seguidos en su dificultad actual (o mayor) → sube 1 (máx. 4).
 * - 2 fallos seguidos (en cualquier dificultad) → baja 1 (mín. 1).
 * Un acierto por debajo del nivel corta la racha de fallos pero no suma para subir.
 * Al cambiar de nivel, ambas rachas vuelven a 0.
 */
export function updateLevel(estado: EstadoAdaptativo, r: ResultadoRespuesta): ResultadoNivel {
  const nivelAntes = estado.niveles[r.competencia];
  const racha = { ...estado.rachas[r.competencia] };

  if (r.correcta) {
    racha.fallos = 0;
    if (r.dificultad >= nivelAntes) racha.aciertos++;
  } else {
    racha.aciertos = 0;
    racha.fallos++;
  }

  let nivelDespues = nivelAntes;
  if (racha.aciertos >= ACIERTOS_PARA_SUBIR) nivelDespues = limitarNivel(nivelAntes + 1);
  else if (racha.fallos >= FALLOS_PARA_BAJAR) nivelDespues = limitarNivel(nivelAntes - 1);

  // Llegar a una racha completa reinicia el conteo aunque el nivel esté en el tope.
  if (racha.aciertos >= ACIERTOS_PARA_SUBIR || racha.fallos >= FALLOS_PARA_BAJAR) {
    racha.aciertos = 0;
    racha.fallos = 0;
  }

  const cambio = nivelDespues > nivelAntes ? 'subida' : nivelDespues < nivelAntes ? 'bajada' : null;

  return {
    estado: {
      ...estado,
      niveles: { ...estado.niveles, [r.competencia]: nivelDespues },
      rachas: { ...estado.rachas, [r.competencia]: racha },
      historial: {
        ...estado.historial,
        [r.itemId]: [...(estado.historial[r.itemId] ?? []), { ts: r.ts, correcta: r.correcta }],
      },
      sesionRespondidos: [...estado.sesionRespondidos, r.itemId],
    },
    nivelAntes,
    nivelDespues,
    cambio,
  };
}

// ══════════════════════════════════════════════════════════════════════════
// §5.1  Diagnóstico inicial ("Prueba de ingreso a la agencia")
// ══════════════════════════════════════════════════════════════════════════

export const DIFICULTADES_DIAGNOSTICO: Dificultad[] = [1, 2, 3];

/**
 * 9 casos: uno por competencia en D1, D2 y D3. Se intercalan las competencias
 * (PS-D1, IAP-D1, PRS-D1, PS-D2…) para que no se sienta como tres bloques.
 * Lanza un error si al banco le falta alguna combinación.
 */
export function itemsDiagnostico(banco: Item[], rng: Rng = Math.random): Item[] {
  const items: Item[] = [];
  for (const d of DIFICULTADES_DIAGNOSTICO) {
    for (const c of COMPETENCIAS) {
      const candidatos = banco.filter((i) => i.competencia === c && i.dificultad === d);
      if (!candidatos.length) throw new Error(`El banco no tiene ítems ${c}-D${d} para el diagnóstico.`);
      items.push(elegir(candidatos, rng));
    }
  }
  return items;
}

/** Nivel inicial por competencia = mayor dificultad acertada (mínimo 1). */
export function nivelesDesdeDiagnostico(
  resultados: Pick<ResultadoRespuesta, 'competencia' | 'dificultad' | 'correcta'>[],
): Record<Competencia, Nivel> {
  const niveles: Record<Competencia, Nivel> = { PS: 1, IAP: 1, PRS: 1 };
  for (const r of resultados) {
    if (r.correcta && r.dificultad > niveles[r.competencia]) niveles[r.competencia] = r.dificultad;
  }
  return niveles;
}

/**
 * Estado tras el diagnóstico: niveles iniciales, historial con los 9 intentos y
 * rachas en cero (el diagnóstico no cuenta para subir/bajar).
 */
export function estadoDesdeDiagnostico(resultados: ResultadoRespuesta[]): EstadoAdaptativo {
  const estado = estadoInicial(nivelesDesdeDiagnostico(resultados));
  for (const r of resultados) {
    estado.historial[r.itemId] = [...(estado.historial[r.itemId] ?? []), { ts: r.ts, correcta: r.correcta }];
  }
  return estado;
}
