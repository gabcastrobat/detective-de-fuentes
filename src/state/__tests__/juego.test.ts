import { describe, expect, it } from 'vitest';
import { banco } from '../../data/banco';
import type { EventoRegistro, IdOpcion, Item } from '../../data/schema';
import { itemsDiagnostico } from '../../engine/adaptive';
import { crearEstudiante, crearReducer, estadoJuegoInicial, type Accion, type EstadoJuego } from '../juego';

const reducer = crearReducer(banco);
const T0 = Date.UTC(2026, 11, 2, 15);
const porId = (id: string) => banco.find((i) => i.id === id)!;
const incorrecta = (i: Item): IdOpcion => i.opciones.find((o) => o.id !== i.correcta)!.id;
const aplicar = (s: EstadoJuego, ...acciones: Accion[]) => acciones.reduce(reducer, s);

function conSesion(diagnosticoCompleto = true): EstadoJuego {
  const e = { ...crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0), diagnosticoCompleto };
  return reducer(estadoJuegoInicial, { tipo: 'INGRESAR', estudiante: e, sesionId: 's1', ts: T0 });
}
const mostrar = (id: string, ts = T0): Accion => ({ tipo: 'MOSTRAR_CASO', itemId: id, modo: 'normal', motivo: 'nuevo', ts });

describe('estudiante nuevo', () => {
  it('toma el grupo del código y solo los expedientes desbloqueados al inicio', () => {
    const e = crearEstudiante('IEPLT-11B-12', 'Detective Puma', '🐆', T0);
    expect(e.grupo).toBe('11B');
    expect(e.expedientesDesbloqueados).toEqual(['constitucion-1991', 'territorio-ambiente']);
    expect(e).toMatchObject({ xp: 0, rango: 'Cadete', niveles: { PS: 1, IAP: 1, PRS: 1 }, diagnosticoCompleto: false });
  });
});

describe('diagnóstico', () => {
  it('9 respuestas → niveles iniciales y diagnóstico completo', () => {
    const ids = itemsDiagnostico(banco, () => 0).map((i) => i.id);
    let s = aplicar(conSesion(false), { tipo: 'INICIAR_DIAGNOSTICO', itemIds: ids, ts: T0 });
    for (const [k, id] of ids.entries()) {
      const it = porId(id);
      if (k > 0) s = reducer(s, { tipo: 'MOSTRAR_CASO', itemId: id, modo: 'diagnostico', motivo: 'diagnostico', ts: T0 });
      // Acierta D1 y D2, falla D3
      s = reducer(s, { tipo: 'RESPONDER', respuesta: it.dificultad < 3 ? it.correcta : incorrecta(it), ts: T0 + 1000 });
    }
    expect(s.diagnostico?.resultados).toHaveLength(9);
    s = reducer(s, { tipo: 'FINALIZAR_DIAGNOSTICO', ts: T0 });
    expect(s.estudiante).toMatchObject({ niveles: { PS: 2, IAP: 2, PRS: 2 }, diagnosticoCompleto: true });
    expect(Object.keys(s.estudiante!.historial)).toHaveLength(9);
    expect(s.diagnostico?.terminado).toBe(true);
    expect(s.estudiante!.xp).toBeGreaterThan(0);
  });

  it('no se pueden usar pistas en el diagnóstico', () => {
    const s = aplicar(conSesion(false), { tipo: 'INICIAR_DIAGNOSTICO', itemIds: ['PS-D1-001'], ts: T0 }, { tipo: 'USAR_PISTA', ts: T0 });
    expect(s.caso?.pistasUsadas).toBe(0);
  });

  it('retoma una prueba a medias en el caso pendiente', () => {
    const d = { itemIds: ['PS-D1-001', 'IAP-D1-001', 'PRS-D1-001'], indice: 1, resultados: [], terminado: false };
    const s = reducer(conSesion(false), { tipo: 'RESTAURAR_DIAGNOSTICO', diagnostico: d, ts: T0 });
    expect(s.caso).toMatchObject({ itemId: 'IAP-D1-001', modo: 'diagnostico' });
    expect(s.diagnostico).toEqual(d);
  });

  it('si ya respondió todo al cerrarse, al retomar la finaliza', () => {
    const r = (itemId: string, dificultad: 1 | 2 | 3, competencia: 'PS' | 'IAP' | 'PRS') => ({ itemId, competencia, dificultad, correcta: true, ts: T0 });
    const d = {
      itemIds: ['PS-D1-001', 'IAP-D2-001', 'PRS-D3-001'],
      indice: 3,
      resultados: [r('PS-D1-001', 1, 'PS'), r('IAP-D2-001', 2, 'IAP'), r('PRS-D3-001', 3, 'PRS')],
      terminado: false,
    };
    const s = reducer(conSesion(false), { tipo: 'RESTAURAR_DIAGNOSTICO', diagnostico: d, ts: T0 });
    expect(s.estudiante).toMatchObject({ diagnosticoCompleto: true, niveles: { PS: 1, IAP: 2, PRS: 3 } });
  });

  it('no retoma si el estudiante ya completó la prueba', () => {
    const d = { itemIds: ['PS-D1-001'], indice: 0, resultados: [], terminado: false };
    expect(reducer(conSesion(true), { tipo: 'RESTAURAR_DIAGNOSTICO', diagnostico: d, ts: T0 }).diagnostico).toBeNull();
  });

  it('no finaliza si faltan respuestas', () => {
    const s = aplicar(conSesion(false), { tipo: 'INICIAR_DIAGNOSTICO', itemIds: ['PS-D1-001', 'PS-D2-001'], ts: T0 }, { tipo: 'FINALIZAR_DIAGNOSTICO', ts: T0 });
    expect(s.estudiante?.diagnosticoCompleto).toBe(false);
  });
});

describe('caso normal', () => {
  it('correcta en D2 sin pistas: +15 XP, racha 1, veredicto completo', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'B', ts: T0 + 41_200 });
    expect(s.estudiante).toMatchObject({ xp: 15, racha: 1 });
    expect(s.veredicto).toMatchObject({ correcta: true, tiempoMs: 41_200, pistasUsadas: 0, nivelAntes: 1, explicacionAbierta: false });
    expect(s.sesionRespondidos).toEqual(['PS-D2-001']);
    expect(s.estudiante!.historial['PS-D2-001']).toEqual([{ ts: T0 + 41_200, correcta: true }]);
  });

  it('cada pista divide el XP; máximo 2 pistas', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'USAR_PISTA', ts: T0 }, { tipo: 'USAR_PISTA', ts: T0 }, { tipo: 'USAR_PISTA', ts: T0 });
    expect(s.caso?.pistasUsadas).toBe(2);
    const r = reducer(s, { tipo: 'RESPONDER', respuesta: 'B', ts: T0 });
    expect(r.estudiante?.xp).toBe(4); // 15 / 4 = 3,75 → 4
  });

  it('solo cuenta la primera respuesta de cada caso', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'A', ts: T0 }, { tipo: 'RESPONDER', respuesta: 'B', ts: T0 });
    expect(s.veredicto?.respuesta).toBe('A');
    expect(s.estudiante?.historial['PS-D2-001']).toHaveLength(1);
  });

  it('no se puede pedir pista después de responder', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'B', ts: T0 }, { tipo: 'USAR_PISTA', ts: T0 });
    expect(s.caso?.pistasUsadas).toBe(0);
  });

  it('incorrecta: 0 XP y reinicia la racha; abrir la explicación da +2 una sola vez', () => {
    let s = aplicar(conSesion(), mostrar('PS-D1-001'), { tipo: 'RESPONDER', respuesta: 'A', ts: T0 });
    expect(s.estudiante?.racha).toBe(1);
    s = aplicar(s, mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'C', ts: T0 });
    expect(s.estudiante).toMatchObject({ xp: 10, racha: 0 });
    s = aplicar(s, { tipo: 'VER_EXPLICACION', ts: T0 }, { tipo: 'VER_EXPLICACION', ts: T0 });
    expect(s.estudiante?.xp).toBe(12);
    expect(s.estudiante?.estadisticas.explicacionesAbiertas).toBe(1);
    expect(s.veredicto).toMatchObject({ explicacionAbierta: true, xpExplicacion: 2 });
  });

  it('abrir la explicación de una correcta no da XP extra pero sí cuenta para "Sin rendirse"', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'B', ts: T0 }, { tipo: 'VER_EXPLICACION', ts: T0 });
    expect(s.estudiante?.xp).toBe(15);
    expect(s.estudiante?.estadisticas.explicacionesAbiertas).toBe(1);
  });

  it('3 aciertos en su nivel suben el nivel y el veredicto lo informa', () => {
    // Nivel 1 en PRS: tres ítems PRS de D1 o más
    let s = conSesion();
    for (const id of ['PRS-D1-001', 'PRS-D2-001']) s = aplicar(s, mostrar(id), { tipo: 'RESPONDER', respuesta: porId(id).correcta, ts: T0 });
    s = aplicar(s, mostrar('PRS-D3-001'), { tipo: 'RESPONDER', respuesta: 'B', ts: T0 });
    expect(s.veredicto).toMatchObject({ cambioNivel: 'subida', nivelAntes: 1, nivelDespues: 2 });
    expect(s.estudiante?.niveles.PRS).toBe(2);
    expect(s.veredicto?.puntaje.bonoRacha).toBe(5); // 3 seguidas
  });

  it('las estadísticas de insignias cuentan correctas por competencia y tipo de fuente', () => {
    const s = aplicar(conSesion(), mostrar('PS-D3-001'), { tipo: 'RESPONDER', respuesta: 'C', ts: T0 });
    expect(s.estudiante?.estadisticas.correctasPorCompetencia.PS).toBe(1);
    expect(s.estudiante?.estadisticas.correctasPorTipoFuente.grafica).toBe(1);
  });

  it('SALIR limpia el juego pero conserva los eventos por guardar', () => {
    const s = aplicar(conSesion(), { tipo: 'SALIR', ts: T0 });
    expect({ ...s, pendientes: [], contador: 0 }).toEqual(estadoJuegoInicial);
    expect(nuevos(s).map((e) => e.evento)).toEqual(['inicio_sesion', 'fin_sesion']);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// Registro de eventos (SPEC §7.3)
// ══════════════════════════════════════════════════════════════════════════
const nuevos = (s: EstadoJuego): EventoRegistro[] => s.pendientes.flatMap((o) => (o.op === 'nuevo' ? [o.evento] : []));
const tipos = (s: EstadoJuego) => nuevos(s).map((e) => e.evento);
const CAMPOS_RESPUESTA = [
  'ts', 'codigo', 'sesionId', 'evento', 'itemId', 'competencia', 'dificultad', 'respuesta', 'correcta',
  'tiempoMs', 'pistasUsadas', 'abrioExplicacion', 'nivelAntes', 'nivelDespues', 'xpGanado',
] as const;

describe('registro de eventos', () => {
  it('INGRESAR registra inicio_sesion con código y sesión', () => {
    expect(nuevos(conSesion())).toEqual([
      { id: 's1-1', ts: T0, codigo: 'IEPLT-11A-07', sesionId: 's1', evento: 'inicio_sesion', detalle: 'grupo=11A' },
    ]);
  });

  it('cada respuesta genera exactamente un evento `respuesta` con todos los campos de 7.3', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'B', ts: T0 + 41_200 });
    const rs = nuevos(s).filter((e) => e.evento === 'respuesta');
    expect(rs).toHaveLength(1);
    for (const c of CAMPOS_RESPUESTA) expect(rs[0][c], c).not.toBeUndefined();
    expect(rs[0]).toMatchObject({
      codigo: 'IEPLT-11A-07',
      sesionId: 's1',
      itemId: 'PS-D2-001',
      competencia: 'PS',
      dificultad: 2,
      respuesta: 'B',
      correcta: true,
      tiempoMs: 41_200,
      pistasUsadas: 0,
      abrioExplicacion: false,
      nivelAntes: 1,
      nivelDespues: 1,
      xpGanado: 15,
      modo: 'normal',
      motivo: 'nuevo',
    });
    expect(s.veredicto?.eventoId).toBe(rs[0].id);
  });

  it('una segunda respuesta al mismo caso no genera otro evento', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'A', ts: T0 }, { tipo: 'RESPONDER', respuesta: 'B', ts: T0 });
    expect(tipos(s).filter((t) => t === 'respuesta')).toHaveLength(1);
  });

  it('abrir la explicación completa la misma respuesta (abrioExplicacion, xpGanado) y registra ver_explicacion', () => {
    const s = aplicar(
      conSesion(),
      mostrar('PS-D2-001'),
      { tipo: 'RESPONDER', respuesta: 'C', ts: T0 },
      { tipo: 'VER_EXPLICACION', ts: T0 + 5000 },
    );
    const respuesta = nuevos(s).find((e) => e.evento === 'respuesta')!;
    const act = s.pendientes.find((o) => o.op === 'actualizar');
    expect(act).toMatchObject({ op: 'actualizar', id: respuesta.id, cambios: { abrioExplicacion: true, xpGanado: 2 } });
    expect(nuevos(s).find((e) => e.evento === 'ver_explicacion')).toMatchObject({ ts: T0 + 5000, itemId: 'PS-D2-001', xpGanado: 2, correcta: false });
    expect(tipos(s).filter((t) => t === 'respuesta')).toHaveLength(1);
  });

  it('cada pista pedida registra un evento pista', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'USAR_PISTA', ts: T0 }, { tipo: 'USAR_PISTA', ts: T0 }, { tipo: 'USAR_PISTA', ts: T0 });
    expect(nuevos(s).filter((e) => e.evento === 'pista').map((e) => e.pistasUsadas)).toEqual([1, 2]);
  });

  it('subir de nivel registra subida_nivel; bajar registra bajada_nivel', () => {
    let s = conSesion();
    for (const id of ['PRS-D1-001', 'PRS-D2-001', 'PRS-D3-001']) s = aplicar(s, mostrar(id), { tipo: 'RESPONDER', respuesta: porId(id).correcta, ts: T0 });
    expect(nuevos(s).find((e) => e.evento === 'subida_nivel')).toMatchObject({ competencia: 'PRS', nivelAntes: 1, nivelDespues: 2 });
    for (const id of ['PRS-D2-001', 'PRS-D3-001']) s = aplicar(s, mostrar(id), { tipo: 'RESPONDER', respuesta: incorrecta(porId(id)), ts: T0 });
    expect(nuevos(s).find((e) => e.evento === 'bajada_nivel')).toMatchObject({ competencia: 'PRS', nivelAntes: 2, nivelDespues: 1 });
  });

  it('ganar una insignia registra el evento insignia', () => {
    let s = conSesion();
    for (let k = 0; k < 20; k++) {
      s = aplicar(s, mostrar('PS-D2-001'), { tipo: 'RESPONDER', respuesta: 'A', ts: T0 }, { tipo: 'VER_EXPLICACION', ts: T0 });
    }
    expect(nuevos(s).filter((e) => e.evento === 'insignia').map((e) => e.detalle)).toEqual(['sin-rendirse']);
  });

  it('el diagnóstico registra inicio y fin con los niveles resultantes', () => {
    const ids = itemsDiagnostico(banco, () => 0).map((i) => i.id);
    let s = aplicar(conSesion(false), { tipo: 'INICIAR_DIAGNOSTICO', itemIds: ids, ts: T0 });
    for (const [k, id] of ids.entries()) {
      if (k > 0) s = reducer(s, { tipo: 'MOSTRAR_CASO', itemId: id, modo: 'diagnostico', motivo: 'diagnostico', ts: T0 });
      s = reducer(s, { tipo: 'RESPONDER', respuesta: porId(id).correcta, ts: T0 });
    }
    s = reducer(s, { tipo: 'FINALIZAR_DIAGNOSTICO', ts: T0 });
    expect(tipos(s).filter((t) => t === 'respuesta')).toHaveLength(9);
    expect(nuevos(s).filter((e) => e.evento === 'respuesta').every((e) => e.modo === 'diagnostico')).toBe(true);
    const fin = nuevos(s).find((e) => e.evento === 'diagnostico_fin')!;
    expect(JSON.parse(fin.detalle!)).toEqual({ aciertos: 9, total: 9, niveles: { PS: 3, IAP: 3, PRS: 3 } });
    expect(tipos(s)[1]).toBe('diagnostico_inicio');
  });

  it('los ids de evento son únicos y EVENTOS_GUARDADOS es idempotente', () => {
    const s = aplicar(conSesion(), mostrar('PS-D2-001'), { tipo: 'USAR_PISTA', ts: T0 }, { tipo: 'RESPONDER', respuesta: 'B', ts: T0 });
    const ids = nuevos(s).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const claves = s.pendientes.slice(0, 2).map((o) => o.clave);
    const una = reducer(s, { tipo: 'EVENTOS_GUARDADOS', claves });
    expect(reducer(una, { tipo: 'EVENTOS_GUARDADOS', claves })).toEqual(una);
    expect(una.pendientes).toHaveLength(s.pendientes.length - 2);
  });

  it('CARGAR conserva lo que falta por guardar de la sesión anterior', () => {
    const salida = aplicar(conSesion(), { tipo: 'SALIR', ts: T0 });
    const otra = reducer(estadoJuegoInicial, {
      tipo: 'INGRESAR',
      estudiante: crearEstudiante('IEPLT-11A-08', 'Detective Puma', '🐆', T0),
      sesionId: 's2',
      ts: T0,
    });
    const s = reducer(salida, { tipo: 'CARGAR', estado: otra });
    expect(nuevos(s).map((e) => `${e.sesionId}:${e.evento}`)).toEqual(['s1:inicio_sesion', 's1:fin_sesion', 's2:inicio_sesion']);
    expect(new Set(s.pendientes.map((o) => o.clave)).size).toBe(3);
  });
});

// ══════════════════════════════════════════════════════════════════════════
// Interrogatorio final (jefe) y expedientes
// ══════════════════════════════════════════════════════════════════════════
const JEFE = ['PS-D1-001', 'PS-D2-001', 'IAP-D2-001', 'IAP-D3-001', 'PRS-D1-001'];

function listoParaJefe(): EstadoJuego {
  const s = conSesion();
  return { ...s, estudiante: { ...s.estudiante!, casosDesdeJefe: 8 } };
}
/** Responde el interrogatorio: `bien` = cuántas de las primeras preguntas acierta. */
function jugarJefe(s: EstadoJuego, bien: number, t0 = T0): EstadoJuego {
  s = reducer(s, { tipo: 'INICIAR_JEFE', itemIds: JEFE, ts: t0 });
  JEFE.forEach((id, k) => {
    const it = porId(id);
    s = reducer(s, { tipo: 'RESPONDER_JEFE', indice: k, respuesta: k < bien ? it.correcta : incorrecta(it), ts: t0 + (k + 1) * 10_000 });
  });
  return s;
}

describe('interrogatorio final', () => {
  it('se habilita después de 8 casos normales (el diagnóstico no cuenta)', () => {
    let s = conSesion();
    expect(reducer(s, { tipo: 'INICIAR_JEFE', itemIds: JEFE, ts: T0 }).jefe).toBeNull();
    for (let k = 0; k < 8; k++) s = aplicar(s, mostrar('PS-D1-001'), { tipo: 'RESPONDER', respuesta: 'A', ts: T0 });
    expect(s.estudiante?.casosDesdeJefe).toBe(8);
    expect(reducer(s, { tipo: 'INICIAR_JEFE', itemIds: JEFE, ts: T0 }).jefe).not.toBeNull();
  });

  it('4 de 5 aprueba, desbloquea el siguiente expediente y reinicia el contador', () => {
    const s = jugarJefe(listoParaJefe(), 4);
    expect(s.jefe).toMatchObject({ terminado: true, aprobado: true, expedienteDesbloqueado: 'participacion-ciudadana' });
    expect(s.estudiante?.expedientesDesbloqueados).toContain('participacion-ciudadana');
    expect(s.estudiante?.casosDesdeJefe).toBe(0);
    expect(tipos(s).slice(-2)).toEqual(['jefe_fin', 'desbloqueo_expediente']);
    expect(nuevos(s).find((e) => e.evento === 'desbloqueo_expediente')?.detalle).toBe('participacion-ciudadana');
  });

  it('3 de 5 no aprueba: nada se desbloquea y puede reintentar de inmediato', () => {
    let s = jugarJefe(listoParaJefe(), 3);
    expect(s.jefe).toMatchObject({ terminado: true, aprobado: false, expedienteDesbloqueado: null });
    expect(s.estudiante?.expedientesDesbloqueados).toEqual(['constitucion-1991', 'territorio-ambiente']);
    expect(s.estudiante?.casosDesdeJefe).toBe(8);
    expect(JSON.parse(nuevos(s).find((e) => e.evento === 'jefe_fin')!.detalle!)).toEqual({ aciertos: 3, total: 5, aprobado: false, intento: 1 });
    s = jugarJefe(s, 5, T0 + 3_600_000);
    expect(s.jefe).toMatchObject({ aprobado: true, intento: 2 });
  });

  it('cada pregunta registra una respuesta con modo=jefe y no cambia el nivel', () => {
    const s = jugarJefe(listoParaJefe(), 5);
    const rs = nuevos(s).filter((e) => e.evento === 'respuesta');
    expect(rs).toHaveLength(5);
    expect(rs.every((r) => r.modo === 'jefe' && r.nivelAntes === r.nivelDespues && r.tiempoMs === 10_000)).toBe(true);
    expect(s.estudiante?.niveles).toEqual({ PS: 1, IAP: 1, PRS: 1 });
    expect(s.estudiante?.xp).toBeGreaterThan(0);
    expect(tipos(s)).toContain('jefe_inicio');
  });

  it('si se acaba el tiempo cuenta como incorrecta sin respuesta, con máximo 90 s', () => {
    let s = reducer(listoParaJefe(), { tipo: 'INICIAR_JEFE', itemIds: JEFE, ts: T0 });
    s = reducer(s, { tipo: 'RESPONDER_JEFE', indice: 0, respuesta: null, ts: T0 + 95_000 });
    const r = nuevos(s).find((e) => e.evento === 'respuesta')!;
    expect(r).toMatchObject({ correcta: false, tiempoMs: 90_000, detalle: 'tiempo_agotado', xpGanado: 0 });
    expect(r.respuesta).toBeUndefined();
    expect(s.jefe?.respuestas[0]).toMatchObject({ respuesta: null, correcta: false });
  });

  it('una respuesta repetida a la misma pregunta (cronómetro + toque) se ignora', () => {
    let s = reducer(listoParaJefe(), { tipo: 'INICIAR_JEFE', itemIds: JEFE, ts: T0 });
    s = reducer(s, { tipo: 'RESPONDER_JEFE', indice: 0, respuesta: 'A', ts: T0 + 1000 });
    const otra = reducer(s, { tipo: 'RESPONDER_JEFE', indice: 0, respuesta: null, ts: T0 + 90_000 });
    expect(otra).toBe(s);
  });

  it('no se puede iniciar otro mientras uno está en curso', () => {
    const s = reducer(listoParaJefe(), { tipo: 'INICIAR_JEFE', itemIds: JEFE, ts: T0 });
    expect(reducer(s, { tipo: 'INICIAR_JEFE', itemIds: JEFE.slice(0, 2), ts: T0 })).toBe(s);
  });

  it('con todos los expedientes abiertos, aprobar no desbloquea nada más', () => {
    const base = listoParaJefe();
    const todos = ['constitucion-1991', 'territorio-ambiente', 'participacion-ciudadana', 'economia-desarrollo'];
    const s = jugarJefe({ ...base, estudiante: { ...base.estudiante!, expedientesDesbloqueados: todos } }, 5);
    expect(s.jefe).toMatchObject({ aprobado: true, expedienteDesbloqueado: null });
    expect(tipos(s)).not.toContain('desbloqueo_expediente');
  });
});

describe('expediente en foco', () => {
  it('solo se puede enfocar un expediente desbloqueado', () => {
    const s = conSesion();
    expect(reducer(s, { tipo: 'ENFOCAR_EXPEDIENTE', expedienteId: 'territorio-ambiente' }).expedienteFoco).toBe('territorio-ambiente');
    expect(reducer(s, { tipo: 'ENFOCAR_EXPEDIENTE', expedienteId: 'economia-desarrollo' }).expedienteFoco).toBeNull();
  });

  it('limita los casos del motor a ese expediente', async () => {
    const { nextItem } = await import('../../engine/adaptive');
    const { estadoMotor } = await import('../juego');
    const e = conSesion().estudiante!;
    for (let k = 0; k < 20; k++) expect(nextItem(estadoMotor(e, [], 'constitucion-1991'), banco)?.item.expediente).toBe('constitucion-1991');
  });

  it('los estudiantes guardados antes de la fase 5 reciben casosDesdeJefe = 0', () => {
    const viejo = { ...crearEstudiante('IEPLT-11A-09', 'Detective Zorro', '🦊', T0) } as Partial<ReturnType<typeof crearEstudiante>>;
    delete viejo.casosDesdeJefe;
    const s = reducer(estadoJuegoInicial, { tipo: 'INGRESAR', estudiante: viejo as ReturnType<typeof crearEstudiante>, sesionId: 's9', ts: T0 });
    expect(s.estudiante?.casosDesdeJefe).toBe(0);
  });
});
