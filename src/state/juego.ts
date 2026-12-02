/**
 * Estado del juego y reducer (puro: la hora llega en cada acción).
 * Une el motor (adaptive, scoring, badges) con lo que ven las pantallas y deja en
 * `pendientes` los eventos de registro (SPEC §7.3) que un efecto guarda en IndexedDB.
 */
import { banco as bancoPorDefecto, expedientes } from '../data/banco';
import type { Competencia, Estudiante, EventoRegistro, IdOpcion, Item, Nivel, Rango } from '../data/schema';
import { nivelesDesdeDiagnostico, updateLevel, type EstadoAdaptativo, type MotivoSeleccion, type ResultadoRespuesta } from '../engine/adaptive';
import { actualizarEstadisticas, estadisticasIniciales, nuevasInsignias } from '../engine/badges';
import { calcularPuntaje, rangoPara, XP_INCORRECTA_CON_EXPLICACION, type Puntaje } from '../engine/scoring';
import type { OpRegistro } from '../storage/db';
import { aciertosParaAprobar, CASOS_PARA_JEFE, SEGUNDOS_POR_PREGUNTA, siguienteExpediente } from '../engine/jefe';

export type ModoCaso = 'normal' | 'diagnostico';

export interface CasoActual {
  itemId: string;
  modo: ModoCaso;
  motivo: MotivoSeleccion | 'diagnostico';
  inicioTs: number;
  pistasUsadas: number;
}

export interface Veredicto {
  itemId: string;
  modo: ModoCaso;
  respuesta: IdOpcion;
  correcta: boolean;
  tiempoMs: number;
  pistasUsadas: number;
  puntaje: Puntaje;
  xpExplicacion: number; // +2 si era incorrecta y abrió la explicación
  explicacionAbierta: boolean;
  nivelAntes: Nivel;
  nivelDespues: Nivel;
  cambioNivel: 'subida' | 'bajada' | null;
  rangoAntes: Rango;
  rangoDespues: Rango;
  insigniasNuevas: string[];
  eventoId: string; // id del evento `respuesta`, para completarlo si abre la explicación
}

export interface Diagnostico {
  itemIds: string[];
  indice: number; // caso que toca (0–8)
  resultados: ResultadoRespuesta[];
  terminado: boolean;
}

export interface RespuestaJefe {
  itemId: string;
  respuesta: IdOpcion | null; // null = se acabó el tiempo
  correcta: boolean;
  tiempoMs: number;
  xp: number;
}

export interface Jefe {
  itemIds: string[];
  indice: number; // pregunta actual
  inicioTs: number; // inicio de la pregunta actual (el cronómetro no se pausa)
  respuestas: RespuestaJefe[];
  terminado: boolean;
  aprobado: boolean | null;
  expedienteDesbloqueado: string | null;
  intento: number; // intentos en esta sesión
}

export interface EstadoJuego {
  estudiante: Estudiante | null;
  sesionId: string | null;
  sesionRespondidos: string[];
  diagnostico: Diagnostico | null;
  caso: CasoActual | null;
  veredicto: Veredicto | null;
  jefe: Jefe | null;
  /** Expediente elegido por el estudiante para sus casos (null = todos los desbloqueados). */
  expedienteFoco: string | null;
  /** Operaciones de registro aún no guardadas en IndexedDB. */
  pendientes: OpRegistro[];
  /** Contador de la sesión: da ids únicos a eventos y orden a las operaciones. */
  contador: number;
}

export type Accion =
  | { tipo: 'INGRESAR'; estudiante: Estudiante; sesionId: string; ts: number }
  | { tipo: 'CARGAR'; estado: EstadoJuego } // reemplaza todo (al entrar con un estudiante guardado)
  | { tipo: 'SALIR'; ts: number }
  | { tipo: 'INICIAR_DIAGNOSTICO'; itemIds: string[]; ts: number }
  | { tipo: 'RESTAURAR_DIAGNOSTICO'; diagnostico: Diagnostico; ts: number }
  | { tipo: 'MOSTRAR_CASO'; itemId: string; modo: ModoCaso; motivo: CasoActual['motivo']; ts: number }
  | { tipo: 'USAR_PISTA'; ts: number }
  | { tipo: 'RESPONDER'; respuesta: IdOpcion; ts: number }
  | { tipo: 'VER_EXPLICACION'; ts: number }
  | { tipo: 'FINALIZAR_DIAGNOSTICO'; ts: number }
  | { tipo: 'INICIAR_JEFE'; itemIds: string[]; ts: number }
  | { tipo: 'RESPONDER_JEFE'; indice: number; respuesta: IdOpcion | null; ts: number }
  | { tipo: 'ENFOCAR_EXPEDIENTE'; expedienteId: string | null }
  | { tipo: 'EVENTOS_GUARDADOS'; claves: string[] };

export const estadoJuegoInicial: EstadoJuego = {
  estudiante: null,
  sesionId: null,
  sesionRespondidos: [],
  diagnostico: null,
  caso: null,
  veredicto: null,
  jefe: null,
  expedienteFoco: null,
  pendientes: [],
  contador: 0,
};

// ── Estudiante nuevo ─────────────────────────────────────────────────────
export function crearEstudiante(codigo: string, alias: string, avatar: string, ts: number): Estudiante {
  return {
    codigo,
    alias,
    avatar,
    grupo: grupoDesdeCodigo(codigo),
    niveles: { PS: 1, IAP: 1, PRS: 1 },
    xp: 0,
    rango: 'Cadete',
    racha: 0,
    insignias: [],
    expedientesDesbloqueados: expedientes.filter((e) => e.desbloqueadoAlInicio).map((e) => e.id),
    historial: {},
    diagnosticoCompleto: false,
    rachasNivel: { PS: { aciertos: 0, fallos: 0 }, IAP: { aciertos: 0, fallos: 0 }, PRS: { aciertos: 0, fallos: 0 } },
    estadisticas: estadisticasIniciales(),
    creadoTs: ts,
    casosDesdeJefe: 0,
  };
}

/** Completa campos agregados en versiones posteriores para estudiantes ya guardados. */
export function completarEstudiante(e: Estudiante): Estudiante {
  return { ...e, casosDesdeJefe: e.casosDesdeJefe ?? 0 };
}

/** Código del docente: PREFIJO-GRUPO-NN (p. ej. IEPLT-11A-07). */
export { CODIGO_REGEX } from '../data/schema';
export const normalizarCodigo = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '');
export function grupoDesdeCodigo(codigo: string): string {
  return codigo.split('-')[1] ?? '';
}

/** Vista del estudiante + sesión como estado del motor adaptativo. `foco` limita a un expediente. */
export function estadoMotor(e: Estudiante, sesionRespondidos: string[], foco?: string | null): EstadoAdaptativo {
  return {
    niveles: e.niveles,
    historial: e.historial,
    rachas: e.rachasNivel,
    sesionRespondidos,
    expedientesPermitidos: foco && e.expedientesDesbloqueados.includes(foco) ? [foco] : e.expedientesDesbloqueados,
  };
}

// ── Registro de eventos ──────────────────────────────────────────────────
type DatosEvento = Omit<EventoRegistro, 'id' | 'codigo' | 'sesionId'>;
type Cambio = { op: 'nuevo'; datos: DatosEvento } | { op: 'actualizar'; id: string; cambios: Partial<EventoRegistro> };

/**
 * Agrega operaciones de registro al estado. Usa el código y la sesión de `s`
 * (si no hay estudiante, no registra nada). Devuelve los ids de los eventos nuevos.
 */
function registrar(s: EstadoJuego, cambios: Cambio[]): { estado: EstadoJuego; ids: string[] } {
  if (!s.estudiante || !s.sesionId || !cambios.length) return { estado: s, ids: [] };
  let contador = s.contador;
  const ids: string[] = [];
  const ops: OpRegistro[] = cambios.map((c) => {
    contador++;
    const clave = `${s.sesionId}:${contador}`;
    if (c.op === 'actualizar') return { clave, op: 'actualizar', id: c.id, cambios: c.cambios };
    const id = `${s.sesionId}-${contador}`;
    ids.push(id);
    return { clave, op: 'nuevo', evento: { id, codigo: s.estudiante!.codigo, sesionId: s.sesionId!, ...c.datos } };
  });
  return { estado: { ...s, contador, pendientes: [...s.pendientes, ...ops] }, ids };
}

const nuevo = (datos: DatosEvento): Cambio => ({ op: 'nuevo', datos });
const eventosInsignia = (ids: string[], ts: number): Cambio[] => ids.map((id) => nuevo({ ts, evento: 'insignia', detalle: id }));

// ── Reducer ──────────────────────────────────────────────────────────────
export function crearReducer(banco: Item[] = bancoPorDefecto) {
  const porId = new Map(banco.map((i) => [i.id, i]));

  return function reducer(s: EstadoJuego, a: Accion): EstadoJuego {
    switch (a.tipo) {
      case 'INGRESAR': {
        const base: EstadoJuego = { ...estadoJuegoInicial, estudiante: completarEstudiante(a.estudiante), sesionId: a.sesionId };
        return registrar(base, [nuevo({ ts: a.ts, evento: 'inicio_sesion', detalle: `grupo=${a.estudiante.grupo}` })]).estado;
      }

      case 'CARGAR':
        // Conserva lo que falte por guardar de la sesión anterior.
        return { ...a.estado, pendientes: [...s.pendientes, ...a.estado.pendientes] };

      case 'SALIR': {
        // El fin de sesión se registra antes de limpiar; las operaciones pendientes sobreviven al reinicio.
        const r = registrar(s, [nuevo({ ts: a.ts, evento: 'fin_sesion', detalle: 'cerrar_sesion' })]).estado;
        return { ...estadoJuegoInicial, pendientes: r.pendientes, contador: r.contador };
      }

      case 'EVENTOS_GUARDADOS': {
        // Idempotente: quitar dos veces las mismas claves no afecta a operaciones nuevas.
        const guardadas = new Set(a.claves);
        return { ...s, pendientes: s.pendientes.filter((o) => !guardadas.has(o.clave)) };
      }

      case 'INICIAR_DIAGNOSTICO': {
        if (!s.estudiante) return s;
        const conDiag: EstadoJuego = {
          ...s,
          diagnostico: { itemIds: a.itemIds, indice: 0, resultados: [], terminado: false },
          caso: { itemId: a.itemIds[0], modo: 'diagnostico', motivo: 'diagnostico', inicioTs: a.ts, pistasUsadas: 0 },
          veredicto: null,
        };
        return registrar(conDiag, [nuevo({ ts: a.ts, evento: 'diagnostico_inicio', detalle: a.itemIds.join(' ') })]).estado;
      }

      case 'RESTAURAR_DIAGNOSTICO': {
        // Retoma la prueba donde quedó: el caso pendiente, o el cierre si ya respondió los 9.
        const d = a.diagnostico;
        if (!s.estudiante || s.estudiante.diagnosticoCompleto || d.terminado || !d.itemIds.every((id) => porId.has(id))) return s;
        const conDiag: EstadoJuego = { ...s, diagnostico: d, caso: null, veredicto: null };
        if (d.indice >= d.itemIds.length) return reducer(conDiag, { tipo: 'FINALIZAR_DIAGNOSTICO', ts: a.ts });
        return { ...conDiag, caso: { itemId: d.itemIds[d.indice], modo: 'diagnostico', motivo: 'diagnostico', inicioTs: a.ts, pistasUsadas: 0 } };
      }

      case 'MOSTRAR_CASO':
        if (!s.estudiante || !porId.has(a.itemId)) return s;
        return { ...s, caso: { itemId: a.itemId, modo: a.modo, motivo: a.motivo, inicioTs: a.ts, pistasUsadas: 0 }, veredicto: null };

      case 'USAR_PISTA': {
        // Sin pistas en el diagnóstico; máximo 2; nunca después de responder.
        if (!s.caso || s.caso.modo === 'diagnostico' || s.veredicto || s.caso.pistasUsadas >= 2) return s;
        const it = porId.get(s.caso.itemId)!;
        const conPista: EstadoJuego = { ...s, caso: { ...s.caso, pistasUsadas: s.caso.pistasUsadas + 1 } };
        return registrar(conPista, [
          nuevo({
            ts: a.ts,
            evento: 'pista',
            itemId: it.id,
            competencia: it.competencia,
            dificultad: it.dificultad,
            pistasUsadas: conPista.caso!.pistasUsadas,
            modo: s.caso.modo,
          }),
        ]).estado;
      }

      case 'RESPONDER':
        return responder(s, a.respuesta, a.ts);

      case 'VER_EXPLICACION': {
        const { estudiante: e, veredicto: v } = s;
        if (!e || !v || v.explicacionAbierta) return s;
        const it = porId.get(v.itemId)!;
        const xpExplicacion = v.correcta ? 0 : XP_INCORRECTA_CON_EXPLICACION;
        const estadisticas = actualizarEstadisticas(e.estadisticas, { tipo: 'ver_explicacion', ts: a.ts });
        const xp = e.xp + xpExplicacion;
        const nuevas = nuevasInsignias(estadisticas, e.insignias);
        const actualizado: EstadoJuego = {
          ...s,
          estudiante: { ...e, xp, rango: rangoPara(xp), estadisticas, insignias: [...e.insignias, ...nuevas] },
          veredicto: {
            ...v,
            explicacionAbierta: true,
            xpExplicacion,
            rangoDespues: rangoPara(xp),
            insigniasNuevas: [...v.insigniasNuevas, ...nuevas],
          },
        };
        return registrar(actualizado, [
          // Completa el evento `respuesta` (sigue habiendo uno solo por respuesta).
          { op: 'actualizar', id: v.eventoId, cambios: { abrioExplicacion: true, xpGanado: v.puntaje.total + xpExplicacion } },
          nuevo({
            ts: a.ts,
            evento: 'ver_explicacion',
            itemId: it.id,
            competencia: it.competencia,
            dificultad: it.dificultad,
            correcta: v.correcta,
            xpGanado: xpExplicacion,
            modo: v.modo,
          }),
          ...eventosInsignia(nuevas, a.ts),
        ]).estado;
      }

      case 'ENFOCAR_EXPEDIENTE': {
        const e = s.estudiante;
        if (!e || (a.expedienteId && !e.expedientesDesbloqueados.includes(a.expedienteId))) return s;
        return { ...s, expedienteFoco: a.expedienteId };
      }

      case 'INICIAR_JEFE': {
        const e = s.estudiante;
        if (!e || !e.diagnosticoCompleto || e.casosDesdeJefe < CASOS_PARA_JEFE || !a.itemIds.length) return s;
        if (s.jefe && !s.jefe.terminado) return s; // ya hay uno en curso
        if (!a.itemIds.every((id) => porId.has(id))) return s;
        const conJefe: EstadoJuego = {
          ...s,
          caso: null,
          veredicto: null,
          jefe: {
            itemIds: a.itemIds,
            indice: 0,
            inicioTs: a.ts,
            respuestas: [],
            terminado: false,
            aprobado: null,
            expedienteDesbloqueado: null,
            intento: (s.jefe?.intento ?? 0) + 1,
          },
        };
        return registrar(conJefe, [nuevo({ ts: a.ts, evento: 'jefe_inicio', modo: 'jefe', detalle: a.itemIds.join(' ') })]).estado;
      }

      case 'RESPONDER_JEFE':
        return responderJefe(s, a.indice, a.respuesta, a.ts);

      case 'FINALIZAR_DIAGNOSTICO': {
        const { estudiante: e, diagnostico: d } = s;
        if (!e || !d || d.resultados.length < d.itemIds.length) return s;
        const niveles = nivelesDesdeDiagnostico(d.resultados);
        const terminado: EstadoJuego = {
          ...s,
          estudiante: {
            ...e,
            niveles,
            diagnosticoCompleto: true,
            rachasNivel: { PS: { aciertos: 0, fallos: 0 }, IAP: { aciertos: 0, fallos: 0 }, PRS: { aciertos: 0, fallos: 0 } },
          },
          diagnostico: { ...d, terminado: true },
          caso: null,
          veredicto: null,
        };
        const aciertos = d.resultados.filter((r) => r.correcta).length;
        return registrar(terminado, [
          nuevo({
            ts: a.ts,
            evento: 'diagnostico_fin',
            modo: 'diagnostico',
            detalle: JSON.stringify({ aciertos, total: d.resultados.length, niveles }),
          }),
        ]).estado;
      }
    }
  };

  function responder(s: EstadoJuego, respuesta: IdOpcion, ts: number): EstadoJuego {
    const { estudiante: e, caso } = s;
    if (!e || !caso || s.veredicto) return s; // una sola respuesta por caso
    const item = porId.get(caso.itemId);
    if (!item) return s;

    const correcta = respuesta === item.correcta;
    const c: Competencia = item.competencia;
    const puntaje = calcularPuntaje({
      dificultad: item.dificultad,
      correcta,
      pistasUsadas: caso.pistasUsadas,
      abrioExplicacion: false, // los +2 llegan con VER_EXPLICACION
      rachaAntes: e.racha,
    });
    const resultado: ResultadoRespuesta = { itemId: item.id, competencia: c, dificultad: item.dificultad, correcta, ts };

    // Nivel: el diagnóstico solo registra; el nivel se fija al terminarlo.
    let { niveles, historial, rachasNivel } = e;
    let sesionRespondidos = [...s.sesionRespondidos, item.id];
    let nivelDespues = e.niveles[c];
    let cambioNivel: Veredicto['cambioNivel'] = null;
    let diagnostico = s.diagnostico;

    if (caso.modo === 'normal') {
      const r = updateLevel(estadoMotor(e, s.sesionRespondidos), resultado);
      ({ niveles, historial, rachas: rachasNivel, sesionRespondidos } = r.estado);
      nivelDespues = r.nivelDespues;
      cambioNivel = r.cambio;
    } else {
      historial = { ...historial, [item.id]: [...(historial[item.id] ?? []), { ts, correcta }] };
      if (diagnostico) diagnostico = { ...diagnostico, resultados: [...diagnostico.resultados, resultado], indice: diagnostico.indice + 1 };
    }

    const estadisticas = actualizarEstadisticas(e.estadisticas, { tipo: 'respuesta', ts, competencia: c, tipoFuente: item.fuente.tipo, correcta });
    const xp = e.xp + puntaje.total;
    const insigniasNuevas = nuevasInsignias(estadisticas, e.insignias);
    const tiempoMs = Math.max(0, ts - caso.inicioTs);
    const nivelAntes = e.niveles[c];

    const actualizado: EstadoJuego = {
      ...s,
      sesionRespondidos,
      diagnostico,
      estudiante: {
        ...e,
        niveles,
        historial,
        rachasNivel,
        estadisticas,
        xp,
        rango: rangoPara(xp),
        racha: puntaje.rachaDespues,
        insignias: [...e.insignias, ...insigniasNuevas],
        casosDesdeJefe: e.casosDesdeJefe + (caso.modo === 'normal' ? 1 : 0),
      },
    };

    const base = { itemId: item.id, competencia: c, dificultad: item.dificultad, modo: caso.modo } as const;
    const { estado, ids } = registrar(actualizado, [
      nuevo({
        ts,
        evento: 'respuesta',
        ...base,
        respuesta,
        correcta,
        tiempoMs,
        pistasUsadas: caso.pistasUsadas,
        abrioExplicacion: false,
        nivelAntes,
        nivelDespues,
        xpGanado: puntaje.total,
        motivo: caso.motivo,
      }),
      ...(cambioNivel
        ? [nuevo({ ts, evento: cambioNivel === 'subida' ? 'subida_nivel' : 'bajada_nivel', ...base, nivelAntes, nivelDespues })]
        : []),
      ...eventosInsignia(insigniasNuevas, ts),
    ]);

    return {
      ...estado,
      veredicto: {
        itemId: item.id,
        modo: caso.modo,
        respuesta,
        correcta,
        tiempoMs,
        pistasUsadas: caso.pistasUsadas,
        puntaje,
        xpExplicacion: 0,
        explicacionAbierta: false,
        nivelAntes,
        nivelDespues,
        cambioNivel,
        rangoAntes: e.rango,
        rangoDespues: rangoPara(xp),
        insigniasNuevas,
        eventoId: ids[0],
      },
    };
  }

  /**
   * Interrogatorio final: sin pistas ni veredicto por pregunta (resultado al final).
   * Suma XP, historial e insignias, pero no mueve el nivel (como el diagnóstico).
   * `indice` hace idempotente la acción (p. ej. el cronómetro y un toque al mismo tiempo).
   */
  function responderJefe(s: EstadoJuego, indice: number, respuesta: IdOpcion | null, ts: number): EstadoJuego {
    const { estudiante: e, jefe } = s;
    if (!e || !jefe || jefe.terminado || indice !== jefe.indice) return s;
    const item = porId.get(jefe.itemIds[indice])!;
    const correcta = respuesta === item.correcta;
    const tiempoMs = Math.min(Math.max(0, ts - jefe.inicioTs), SEGUNDOS_POR_PREGUNTA * 1000);
    const puntaje = calcularPuntaje({ dificultad: item.dificultad, correcta, pistasUsadas: 0, abrioExplicacion: false, rachaAntes: e.racha });
    const estadisticas = actualizarEstadisticas(e.estadisticas, { tipo: 'respuesta', ts, competencia: item.competencia, tipoFuente: item.fuente.tipo, correcta });
    const xp = e.xp + puntaje.total;
    const insigniasNuevas = nuevasInsignias(estadisticas, e.insignias);
    const respuestas = [...jefe.respuestas, { itemId: item.id, respuesta, correcta, tiempoMs, xp: puntaje.total }];
    const nivel = e.niveles[item.competencia];

    let estudiante: Estudiante = {
      ...e,
      xp,
      rango: rangoPara(xp),
      racha: puntaje.rachaDespues,
      estadisticas,
      insignias: [...e.insignias, ...insigniasNuevas],
      historial: { ...e.historial, [item.id]: [...(e.historial[item.id] ?? []), { ts, correcta }] },
    };
    const cambios: Cambio[] = [
      nuevo({
        ts,
        evento: 'respuesta',
        itemId: item.id,
        competencia: item.competencia,
        dificultad: item.dificultad,
        ...(respuesta ? { respuesta } : {}),
        correcta,
        tiempoMs,
        pistasUsadas: 0,
        abrioExplicacion: false,
        nivelAntes: nivel,
        nivelDespues: nivel,
        xpGanado: puntaje.total,
        modo: 'jefe',
        ...(respuesta ? {} : { detalle: 'tiempo_agotado' }),
      }),
      ...eventosInsignia(insigniasNuevas, ts),
    ];

    let siguienteJefe: Jefe = { ...jefe, respuestas, indice: indice + 1, inicioTs: ts };
    if (respuestas.length === jefe.itemIds.length) {
      const aciertos = respuestas.filter((r) => r.correcta).length;
      const aprobado = aciertos >= aciertosParaAprobar(respuestas.length);
      const desbloqueo = aprobado ? siguienteExpediente(expedientes, estudiante.expedientesDesbloqueados) : null;
      if (aprobado) {
        estudiante = {
          ...estudiante,
          casosDesdeJefe: 0,
          expedientesDesbloqueados: desbloqueo ? [...estudiante.expedientesDesbloqueados, desbloqueo.id] : estudiante.expedientesDesbloqueados,
        };
      }
      siguienteJefe = { ...siguienteJefe, terminado: true, aprobado, expedienteDesbloqueado: desbloqueo?.id ?? null };
      cambios.push(
        nuevo({ ts, evento: 'jefe_fin', modo: 'jefe', detalle: JSON.stringify({ aciertos, total: respuestas.length, aprobado, intento: jefe.intento }) }),
        ...(desbloqueo ? [nuevo({ ts, evento: 'desbloqueo_expediente', detalle: desbloqueo.id })] : []),
      );
    }

    return registrar({ ...s, estudiante, jefe: siguienteJefe, sesionRespondidos: [...s.sesionRespondidos, item.id] }, cambios).estado;
  }
}
