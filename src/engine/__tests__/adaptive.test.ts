import { describe, expect, it } from 'vitest';
import {
  estadoDesdeDiagnostico,
  estadoInicial,
  itemsDiagnostico,
  nextItem,
  nivelesDesdeDiagnostico,
  nuevaSesion,
  updateLevel,
  type EstadoAdaptativo,
  type ResultadoRespuesta,
} from '../adaptive';
import { banco as bancoReal } from '../../data/banco';
import type { Competencia, Dificultad, Item } from '../../data/schema';
import { AHORA, DIA, bancoCompleto, item, secuencia, sinVariar } from './helpers';

const opts = { ahora: AHORA, rng: sinVariar };

const resultado = (i: Item, correcta: boolean, ts = AHORA): ResultadoRespuesta => ({
  itemId: i.id,
  competencia: i.competencia,
  dificultad: i.dificultad,
  correcta,
  ts,
});

/** Responde en secuencia y devuelve el estado final. */
function responder(estado: EstadoAdaptativo, respuestas: [Item, boolean][]): EstadoAdaptativo {
  return respuestas.reduce((e, [i, ok]) => updateLevel(e, resultado(i, ok)).estado, estado);
}

// ══════════════════════════════════════════════════════════════════════════
describe('nextItem: elección de competencia', () => {
  it('elige la competencia con menor nivel', () => {
    const e = estadoInicial({ PS: 3, IAP: 2, PRS: 1 });
    expect(nextItem(e, bancoCompleto(), opts)?.competencia).toBe('PRS');
  });

  it('en empate elige la menos jugada en la sesión', () => {
    const banco = bancoCompleto();
    const e = { ...estadoInicial({ PS: 2, IAP: 2, PRS: 3 }), sesionRespondidos: ['PS-D2-001'] };
    expect(nextItem(e, banco, opts)?.competencia).toBe('IAP');
  });

  it('con probabilidad del 30 % elige otra competencia al azar', () => {
    const e = estadoInicial({ PS: 1, IAP: 2, PRS: 3 });
    // 0.1 < 0.3 → variar; 0 → primera de las otras (IAP); 0.5 → segunda (PRS)
    expect(nextItem(e, bancoCompleto(), { ahora: AHORA, rng: secuencia(0.1, 0) })?.competencia).toBe('IAP');
    expect(nextItem(e, bancoCompleto(), { ahora: AHORA, rng: secuencia(0.1, 0.5) })?.competencia).toBe('PRS');
  });

  it('con 0.3 o más no varía', () => {
    const e = estadoInicial({ PS: 1, IAP: 2, PRS: 3 });
    expect(nextItem(e, bancoCompleto(), { ahora: AHORA, rng: secuencia(0.3) })?.competencia).toBe('PS');
  });

  it('varía en ~30 % de los casos con Math.random', () => {
    const e = estadoInicial({ PS: 1, IAP: 2, PRS: 3 });
    const banco = bancoCompleto();
    let otras = 0;
    for (let k = 0; k < 4000; k++) if (nextItem(e, banco, { ahora: AHORA })!.competencia !== 'PS') otras++;
    expect(otras / 4000).toBeGreaterThan(0.26);
    expect(otras / 4000).toBeLessThan(0.34);
  });
});

describe('nextItem: dificultad e ítem', () => {
  it('la dificultad objetivo es el nivel de la competencia', () => {
    const s = nextItem(estadoInicial({ PS: 3, IAP: 4, PRS: 4 }), bancoCompleto(), opts)!;
    expect(s).toMatchObject({ competencia: 'PS', dificultadObjetivo: 3, motivo: 'nuevo' });
    expect(s.item.dificultad).toBe(3);
  });

  it('prefiere ítems nunca respondidos', () => {
    const banco = [item('PS', 1, 1), item('PS', 1, 2)];
    const e = { ...estadoInicial({ IAP: 4, PRS: 4 }), historial: { 'PS-D1-002': [{ ts: AHORA - 10 * DIA, correcta: false }] } };
    expect(nextItem(e, banco, opts)?.item.id).toBe('PS-D1-001');
  });

  it('si no hay nuevos, usa uno fallado hace más de 3 días', () => {
    const banco = [item('PS', 1, 1), item('PS', 1, 2), item('PS', 1, 3)];
    const e = {
      ...estadoInicial({ IAP: 4, PRS: 4 }),
      historial: {
        'PS-D1-001': [{ ts: AHORA - 10 * DIA, correcta: true }], // acertado: no se repasa
        'PS-D1-002': [{ ts: AHORA - 4 * DIA, correcta: false }], // repaso válido
        'PS-D1-003': [{ ts: AHORA - 1 * DIA, correcta: false }], // fallado hace poco
      },
    };
    expect(nextItem(e, banco, opts)).toMatchObject({ item: { id: 'PS-D1-002' }, motivo: 'repaso' });
  });

  it('un ítem fallado y luego acertado no cuenta como repaso', () => {
    const banco = [item('PS', 1, 1), item('IAP', 1, 1)];
    const e = {
      ...estadoInicial({ IAP: 2, PRS: 4 }),
      historial: { 'PS-D1-001': [{ ts: AHORA - 9 * DIA, correcta: false }, { ts: AHORA - 8 * DIA, correcta: true }] },
    };
    expect(nextItem(e, banco, opts)?.item.id).not.toBe('PS-D1-001');
  });

  it('exactamente 3 días no basta para repasar', () => {
    const banco = [item('PS', 1, 1), item('IAP', 1, 1)];
    const e = { ...estadoInicial({ IAP: 2, PRS: 4 }), historial: { 'PS-D1-001': [{ ts: AHORA - 3 * DIA, correcta: false }] } };
    expect(nextItem(e, banco, opts)?.item.id).toBe('IAP-D1-001');
  });

  it('si se agota la dificultad objetivo, baja una dificultad', () => {
    const banco = [item('PS', 1, 1), item('PS', 2, 1), item('PS', 3, 1)];
    const e = { ...estadoInicial({ PS: 3, IAP: 4, PRS: 4 }), historial: { 'PS-D3-001': [{ ts: AHORA, correcta: true }] } };
    expect(nextItem(e, banco, opts)).toMatchObject({ item: { id: 'PS-D2-001' }, motivo: 'dificultad_menor', dificultadObjetivo: 3 });
  });

  it('baja varias dificultades si hace falta', () => {
    const banco = [item('PS', 1, 1), item('PS', 4, 1)];
    const e = { ...estadoInicial({ PS: 3, IAP: 4, PRS: 4 }) };
    expect(nextItem(e, banco, opts)?.item.id).toBe('PS-D1-001');
  });

  it('si se agota la competencia, pasa a la siguiente', () => {
    const banco = [item('PS', 1, 1), item('IAP', 2, 1)];
    const e = { ...estadoInicial({ PS: 1, IAP: 2, PRS: 3 }), historial: { 'PS-D1-001': [{ ts: AHORA, correcta: true }] } };
    expect(nextItem(e, banco, opts)).toMatchObject({ item: { id: 'IAP-D2-001' }, motivo: 'otra_competencia' });
  });

  it('si ninguna regla encuentra ítem, da cualquiera no visto en la sesión, lo más cerca posible', () => {
    // Todos respondidos bien en sesiones anteriores; nada para repasar.
    const banco = [item('PS', 1, 1), item('PS', 3, 1), item('IAP', 2, 1)];
    const historial = Object.fromEntries(banco.map((i) => [i.id, [{ ts: AHORA - DIA, correcta: true }]]));
    const e = { ...estadoInicial({ PS: 2, IAP: 3, PRS: 4 }), historial };
    const s = nextItem(e, banco, opts)!;
    expect(s.motivo).toBe('cualquiera_disponible');
    expect(s.item.competencia).toBe('PS'); // misma competencia (distancia de dificultad 1)
  });

  it('respeta los expedientes permitidos', () => {
    const banco = [item('PS', 1, 1, 'bloqueado'), item('IAP', 1, 1, 'abierto')];
    const e = { ...estadoInicial(), expedientesPermitidos: ['abierto'] };
    expect(nextItem(e, banco, opts)?.item.id).toBe('IAP-D1-001');
  });

  it('devuelve null si no hay ítems', () => {
    expect(nextItem(estadoInicial(), [], opts)).toBeNull();
    expect(nextItem({ ...estadoInicial(), expedientesPermitidos: ['nada'] }, bancoCompleto(), opts)).toBeNull();
  });
});

describe('nextItem: no repetir en la sesión', () => {
  it('recorre todo el banco sin repetir mientras queden ítems (con azar real y aciertos/fallos)', () => {
    for (let intento = 0; intento < 50; intento++) {
      const banco = bancoCompleto(2); // 24 ítems
      let e = estadoInicial({ PS: 2, IAP: 1, PRS: 3 });
      const vistos = new Set<string>();
      for (let k = 0; k < banco.length; k++) {
        const s = nextItem(e, banco, { ahora: AHORA })!;
        expect(vistos.has(s.item.id)).toBe(false);
        vistos.add(s.item.id);
        e = updateLevel(e, resultado(s.item, Math.random() < 0.6)).estado;
      }
      expect(vistos.size).toBe(banco.length);
    }
  });

  it('cuando todo el banco salió en la sesión, repite el visto hace más tiempo y nunca el último', () => {
    const banco = [item('PS', 1, 1), item('PS', 1, 2), item('IAP', 1, 1)];
    const e = { ...estadoInicial(), sesionRespondidos: ['PS-D1-002', 'IAP-D1-001', 'PS-D1-001'] };
    expect(nextItem(e, banco, opts)).toMatchObject({ item: { id: 'PS-D1-002' }, motivo: 'repetido' });
  });

  it('con un solo ítem en el banco, lo repite', () => {
    const banco = [item('PS', 1, 1)];
    const e = { ...estadoInicial(), sesionRespondidos: ['PS-D1-001'] };
    expect(nextItem(e, banco, opts)?.item.id).toBe('PS-D1-001');
  });

  it('nuevaSesion libera los ítems de la sesión anterior', () => {
    const banco = [item('PS', 1, 1)];
    const e = updateLevel(estadoInicial(), resultado(banco[0], false, AHORA - 5 * DIA)).estado;
    expect(nextItem(e, banco, opts)?.motivo).toBe('repetido');
    expect(nextItem(nuevaSesion(e), banco, opts)?.motivo).toBe('repaso');
  });
});

// ══════════════════════════════════════════════════════════════════════════
describe('updateLevel', () => {
  const d = (c: Competencia, dif: Dificultad, n: number) => item(c, dif, n);

  it('3 aciertos seguidos en su dificultad suben 1 nivel', () => {
    let e = estadoInicial({ PS: 2 });
    e = responder(e, [[d('PS', 2, 1), true], [d('PS', 2, 2), true]]);
    expect(e.niveles.PS).toBe(2);
    const r = updateLevel(e, resultado(d('PS', 2, 3), true));
    expect(r).toMatchObject({ nivelAntes: 2, nivelDespues: 3, cambio: 'subida' });
    expect(r.estado.rachas.PS).toEqual({ aciertos: 0, fallos: 0 });
  });

  it('aciertos por debajo del nivel no suman para subir', () => {
    const e = responder(estadoInicial({ PS: 3 }), [
      [d('PS', 2, 1), true],
      [d('PS', 2, 2), true],
      [d('PS', 1, 1), true],
    ]);
    expect(e.niveles.PS).toBe(3);
    expect(e.rachas.PS.aciertos).toBe(0);
  });

  it('un acierto por encima del nivel sí suma', () => {
    const e = responder(estadoInicial({ PS: 1 }), [
      [d('PS', 1, 1), true],
      [d('PS', 2, 1), true],
      [d('PS', 1, 2), true],
    ]);
    expect(e.niveles.PS).toBe(2);
  });

  it('un fallo reinicia la racha de aciertos', () => {
    const e = responder(estadoInicial({ PS: 2 }), [
      [d('PS', 2, 1), true],
      [d('PS', 2, 2), true],
      [d('PS', 2, 3), false],
      [d('PS', 2, 4), true],
    ]);
    expect(e.niveles.PS).toBe(2);
    expect(e.rachas.PS).toEqual({ aciertos: 1, fallos: 0 });
  });

  it('2 fallos seguidos bajan 1 nivel', () => {
    const e = responder(estadoInicial({ IAP: 3 }), [[d('IAP', 3, 1), false]]);
    const r = updateLevel(e, resultado(d('IAP', 3, 2), false));
    expect(r).toMatchObject({ nivelAntes: 3, nivelDespues: 2, cambio: 'bajada' });
  });

  it('un acierto (aunque sea por debajo del nivel) corta la racha de fallos', () => {
    const e = responder(estadoInicial({ IAP: 3 }), [
      [d('IAP', 3, 1), false],
      [d('IAP', 1, 1), true],
      [d('IAP', 3, 2), false],
    ]);
    expect(e.niveles.IAP).toBe(3);
  });

  it('no sube de 4 ni baja de 1', () => {
    const alto = responder(estadoInicial({ PRS: 4 }), [1, 2, 3].map((n) => [d('PRS', 4, n), true] as [Item, boolean]));
    expect(alto.niveles.PRS).toBe(4);
    const r = updateLevel(responder(estadoInicial({ PRS: 1 }), [[d('PRS', 1, 1), false]]), resultado(d('PRS', 1, 2), false));
    expect(r).toMatchObject({ nivelDespues: 1, cambio: null });
  });

  it('en el tope, la racha completa se reinicia (no se acumula)', () => {
    const e = responder(estadoInicial({ PRS: 4 }), [1, 2, 3].map((n) => [d('PRS', 4, n), true] as [Item, boolean]));
    expect(e.rachas.PRS.aciertos).toBe(0);
  });

  it('solo afecta a la competencia respondida', () => {
    const e = responder(estadoInicial({ PS: 2, IAP: 2, PRS: 2 }), [
      [d('PS', 2, 1), false],
      [d('IAP', 2, 1), false],
    ]);
    expect(e.niveles).toEqual({ PS: 2, IAP: 2, PRS: 2 });
  });

  it('registra el intento en el historial y en la sesión', () => {
    const i = d('PS', 1, 1);
    const e = responder(estadoInicial(), [[i, false], [i, true]]);
    expect(e.historial['PS-D1-001']).toEqual([
      { ts: AHORA, correcta: false },
      { ts: AHORA, correcta: true },
    ]);
    expect(e.sesionRespondidos).toEqual(['PS-D1-001', 'PS-D1-001']);
  });

  it('no muta el estado de entrada', () => {
    const e = estadoInicial({ PS: 2 });
    const copia = structuredClone(e);
    updateLevel(e, resultado(d('PS', 2, 1), true));
    expect(e).toEqual(copia);
  });
});

// ══════════════════════════════════════════════════════════════════════════
describe('diagnóstico', () => {
  it('arma 9 casos con D1–D3 de cada competencia, intercalados', () => {
    const items = itemsDiagnostico(bancoReal, sinVariar);
    expect(items.map((i) => `${i.competencia}-${i.dificultad}`)).toEqual([
      'PS-1', 'IAP-1', 'PRS-1', 'PS-2', 'IAP-2', 'PRS-2', 'PS-3', 'IAP-3', 'PRS-3',
    ]);
  });

  it('falla con un mensaje claro si falta una combinación', () => {
    expect(() => itemsDiagnostico([item('PS', 1)])).toThrow(/IAP-D1/);
  });

  it('nivel inicial = mayor dificultad acertada, mínimo 1', () => {
    const r = (competencia: Competencia, dificultad: Dificultad, correcta: boolean) => ({ competencia, dificultad, correcta });
    expect(
      nivelesDesdeDiagnostico([
        r('PS', 1, true), r('PS', 2, false), r('PS', 3, true), // acierta D3 aunque falle D2 → 3
        r('IAP', 1, true), r('IAP', 2, true), r('IAP', 3, false), // → 2
        r('PRS', 1, false), r('PRS', 2, false), r('PRS', 3, false), // ninguna → 1
      ]),
    ).toEqual({ PS: 3, IAP: 2, PRS: 1 });
  });

  it('estadoDesdeDiagnostico guarda el historial sin rachas ni ítems de sesión', () => {
    const items = itemsDiagnostico(bancoReal, sinVariar);
    const e = estadoDesdeDiagnostico(items.map((i) => resultado(i, i.dificultad === 1)));
    expect(e.niveles).toEqual({ PS: 1, IAP: 1, PRS: 1 });
    expect(Object.keys(e.historial)).toHaveLength(9);
    expect(e.sesionRespondidos).toEqual([]);
    expect(e.rachas.PS).toEqual({ aciertos: 0, fallos: 0 });
  });
});
