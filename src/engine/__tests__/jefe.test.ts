import { describe, expect, it } from 'vitest';
import { estadoInicial } from '../adaptive';
import { aciertosParaAprobar, itemsJefe, siguienteExpediente } from '../jefe';
import type { Expediente } from '../../data/schema';
import { AHORA, bancoCompleto, item, sinVariar } from './helpers';

const opts = { ahora: AHORA, rng: sinVariar };

describe('itemsJefe', () => {
  it('elige 5 ítems distintos, empezando por la división de menor nivel', () => {
    const items = itemsJefe(estadoInicial({ PS: 3, IAP: 1, PRS: 2 }), bancoCompleto(2), opts);
    expect(items).toHaveLength(5);
    expect(new Set(items.map((i) => i.id)).size).toBe(5);
    expect(items[0]).toMatchObject({ competencia: 'IAP', dificultad: 1 });
  });

  it('reparte entre divisiones (la menos jugada en el interrogatorio va primero en los empates)', () => {
    const items = itemsJefe(estadoInicial({ PS: 2, IAP: 2, PRS: 2 }), bancoCompleto(2), opts);
    const porComp = items.reduce<Record<string, number>>((m, i) => ({ ...m, [i.competencia]: (m[i.competencia] ?? 0) + 1 }), {});
    expect(Object.keys(porComp).sort()).toEqual(['IAP', 'PRS', 'PS']);
  });

  it('evita lo visto en la sesión si hay alternativas', () => {
    const banco = bancoCompleto(2);
    const sesion = banco.filter((i) => i.dificultad === 1).slice(0, 3).map((i) => i.id);
    const items = itemsJefe({ ...estadoInicial(), sesionRespondidos: sesion }, banco, opts);
    expect(items.some((i) => sesion.includes(i.id))).toBe(false);
  });

  it('solo usa expedientes desbloqueados', () => {
    const banco = [...bancoCompleto(2), item('PS', 1, 99, 'bloqueado')];
    const items = itemsJefe({ ...estadoInicial(), expedientesPermitidos: ['exp-a'] }, banco, opts);
    expect(items.every((i) => i.expediente === 'exp-a')).toBe(true);
  });

  it('con un banco pequeño devuelve menos preguntas, sin repetir', () => {
    const banco = [item('PS', 1, 1), item('IAP', 1, 1), item('PRS', 1, 1)];
    const items = itemsJefe(estadoInicial(), banco, opts);
    expect(items.map((i) => i.id).sort()).toEqual(['IAP-D1-001', 'PRS-D1-001', 'PS-D1-001']);
  });
});

describe('aprobar y desbloquear', () => {
  it('4 de 5 para aprobar; 80 % si hay menos preguntas', () => {
    expect(aciertosParaAprobar(5)).toBe(4);
    expect(aciertosParaAprobar(3)).toBe(3);
    expect(aciertosParaAprobar(4)).toBe(4);
  });

  it('el siguiente expediente es el primero bloqueado según su orden', () => {
    const exps: Expediente[] = [
      { id: 'c', titulo: 'C', descripcion: '', orden: 3, desbloqueadoAlInicio: false },
      { id: 'a', titulo: 'A', descripcion: '', orden: 1, desbloqueadoAlInicio: true },
      { id: 'b', titulo: 'B', descripcion: '', orden: 2, desbloqueadoAlInicio: false },
    ];
    expect(siguienteExpediente(exps, ['a'])?.id).toBe('b');
    expect(siguienteExpediente(exps, ['a', 'b'])?.id).toBe('c');
    expect(siguienteExpediente(exps, ['a', 'b', 'c'])).toBeNull();
  });
});
