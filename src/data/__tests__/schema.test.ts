import { describe, expect, it } from 'vitest';
import { banco, erroresBanco, expedientes } from '../banco';
import { validarBanco, validarItem, COMPETENCIAS } from '../schema';
import ps from '../items/ps.json';

const base = () => structuredClone(ps[1]) as Record<string, unknown>; // PS-D2-001, válido
const expIds = new Set(expedientes.map((e) => e.id));
const campos = (raw: unknown) => validarItem(raw, expIds).map((e) => e.campo);

describe('banco semilla', () => {
  it('carga todo el banco sin errores', () => {
    expect(erroresBanco).toEqual([]);
    expect(banco.length).toBeGreaterThanOrEqual(9); // crecerá cuando el equipo agregue preguntas
  });

  it('tiene D1, D2 y D3 para cada competencia (diagnóstico)', () => {
    for (const c of COMPETENCIAS)
      for (const d of [1, 2, 3])
        expect(banco.some((i) => i.competencia === c && i.dificultad === d), `${c}-D${d}`).toBe(true);
  });
});

describe('validador', () => {
  it('acepta un ítem bien formado', () => {
    expect(validarItem(base(), expIds)).toEqual([]);
  });

  it('rechaza algo que no es objeto', () => {
    expect(campos('hola')).toEqual(['(raíz)']);
  });

  it('rechaza 3 opciones', () => {
    const i = base();
    i.opciones = (i.opciones as unknown[]).slice(0, 3);
    expect(campos(i)).toContain('opciones');
  });

  it('rechaza una opción incorrecta sin porQueNo', () => {
    const i = base();
    (i.opciones as Record<string, unknown>[])[0].porQueNo = null;
    expect(campos(i)).toContain('opciones[0].porQueNo');
  });

  it('rechaza la opción correcta con porQueNo', () => {
    const i = base();
    (i.opciones as Record<string, unknown>[])[1].porQueNo = 'algo';
    expect(campos(i)).toContain('opciones[1].porQueNo');
  });

  it('rechaza una respuesta correcta fuera de A–D', () => {
    const i = base();
    i.correcta = 'E';
    expect(campos(i)).toContain('correcta');
  });

  it('rechaza un id que no coincide con competencia o dificultad', () => {
    const i = base();
    i.dificultad = 3;
    expect(campos(i)).toContain('id');
  });

  it('rechaza un expediente inexistente', () => {
    const i = base();
    i.expediente = 'no-existe';
    expect(campos(i)).toContain('expediente');
  });

  it('rechaza un número de pistas distinto de 2', () => {
    const i = base();
    i.pistas = ['solo una'];
    expect(campos(i)).toContain('pistas');
  });

  it('rechaza un texto de más de 120 palabras', () => {
    const i = base();
    (i.fuente as Record<string, unknown>).contenido = 'palabra '.repeat(121);
    expect(campos(i)).toContain('fuente.contenido');
  });

  it('rechaza una gráfica con series de longitud distinta a las etiquetas', () => {
    const i = structuredClone(ps[2]) as Record<string, unknown>; // PS-D3-001 (gráfica)
    const datos = (i.fuente as { datos: { series: { valores: number[] }[] } }).datos;
    datos.series[0].valores.pop();
    expect(campos(i)).toContain('fuente.datos');
  });

  it('rechaza una imagen que no es WebP', () => {
    const i = base();
    i.fuente = { tipo: 'imagen', titulo: 'Mapa', contenido: null, datos: null, imagen: '/img/fuentes/mapa.png', referencia: '' };
    expect(campos(i)).toContain('fuente.imagen');
  });

  it('descarta del banco los ítems inválidos y los ids duplicados', () => {
    const malo = base();
    malo.id = 'PS-D2-002';
    malo.correcta = 'Z';
    const r = validarBanco([base(), base(), malo], expedientes);
    expect(r.validos).toHaveLength(1);
    expect(r.errores.map((e) => e.mensaje)).toContain('Id duplicado en el banco.');
    expect(r.errores.some((e) => e.itemId === 'PS-D2-002')).toBe(true);
  });
});
