import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EventoRegistro } from '../../data/schema';
import { crearEstudiante } from '../../state/juego';
import {
  aplicarOps,
  cargarEstudiante,
  cerrarDB,
  guardarEstudiante,
  leerConfig,
  migrarDesdeLocalStorage,
  NOMBRE_DB,
  todosLosEstudiantes,
  todosLosEventos,
  type OpRegistro,
} from '../db';
import { cerrarSesionPendiente, guardarOps, logEvent } from '../logger';
import { crearPin, hayPin, verificarPin } from '../pin';

const T0 = Date.UTC(2026, 11, 2, 15);
const ev = (n: number, evento: EventoRegistro['evento'] = 'respuesta', extra: Partial<EventoRegistro> = {}): EventoRegistro => ({
  id: `s1-${n}`,
  ts: T0 + n,
  codigo: 'IEPLT-11A-07',
  sesionId: 's1',
  evento,
  ...extra,
});
const nuevo = (e: EventoRegistro): OpRegistro => ({ clave: e.id, op: 'nuevo', evento: e });

beforeEach(async () => {
  await cerrarDB();
  await new Promise<void>((ok, mal) => {
    const r = indexedDB.deleteDatabase(NOMBRE_DB);
    r.onsuccess = () => ok();
    r.onerror = () => mal(r.error);
  });
});
afterEach(() => cerrarDB());

describe('eventos', () => {
  it('guarda en orden y repetir una escritura no duplica', async () => {
    const ops = [nuevo(ev(1, 'inicio_sesion')), nuevo(ev(2))];
    await aplicarOps(ops);
    await aplicarOps(ops); // p. ej. StrictMode o reintento
    expect((await todosLosEventos()).map((e) => e.id)).toEqual(['s1-1', 's1-2']);
  });

  it('actualizar completa un evento existente sin crear otro', async () => {
    await aplicarOps([nuevo(ev(1, 'respuesta', { abrioExplicacion: false, xpGanado: 0 }))]);
    await aplicarOps([{ clave: 'x', op: 'actualizar', id: 's1-1', cambios: { abrioExplicacion: true, xpGanado: 2 } }]);
    const todos = await todosLosEventos();
    expect(todos).toHaveLength(1);
    expect(todos[0]).toMatchObject({ abrioExplicacion: true, xpGanado: 2, codigo: 'IEPLT-11A-07' });
  });

  it('un lote que repite operaciones ya guardadas queda igual (nuevo + actualizar)', async () => {
    const r = nuevo(ev(1, 'respuesta', { abrioExplicacion: false }));
    const upd: OpRegistro = { clave: 'u', op: 'actualizar', id: 's1-1', cambios: { abrioExplicacion: true } };
    await aplicarOps([r]);
    await aplicarOps([r, upd]);
    expect((await todosLosEventos())[0].abrioExplicacion).toBe(true);
  });

  it('ordena por hora y luego por número de evento', async () => {
    await aplicarOps([nuevo({ ...ev(10), ts: T0 }), nuevo({ ...ev(2), ts: T0 }), nuevo({ ...ev(1), ts: T0 + 5 })]);
    expect((await todosLosEventos()).map((e) => e.id)).toEqual(['s1-2', 's1-10', 's1-1']);
  });
});

describe('sesiones', () => {
  it('una sesión sin cierre se cierra al abrir de nuevo, con la hora de su último evento', async () => {
    await guardarOps([nuevo(ev(1, 'inicio_sesion')), nuevo(ev(2))]);
    const fin = await cerrarSesionPendiente();
    expect(fin).toMatchObject({ id: 's1-fin', evento: 'fin_sesion', ts: T0 + 2, detalle: 'sin_cierre_explicito' });
    expect(await cerrarSesionPendiente()).toBeNull(); // solo una vez
    expect((await todosLosEventos()).map((e) => e.evento)).toEqual(['inicio_sesion', 'respuesta', 'fin_sesion']);
  });

  it('una sesión cerrada con "Cerrar sesión" no se vuelve a cerrar', async () => {
    await guardarOps([nuevo(ev(1, 'inicio_sesion')), nuevo(ev(2, 'fin_sesion'))]);
    expect(await cerrarSesionPendiente()).toBeNull();
  });

  it('logEvent guarda un evento suelto', async () => {
    await logEvent(ev(1, 'pista'));
    expect(await todosLosEventos()).toHaveLength(1);
  });
});

describe('estudiantes y migración', () => {
  it('guarda y carga estudiantes por código', async () => {
    await guardarEstudiante(crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0));
    expect((await cargarEstudiante('IEPLT-11A-07'))?.alias).toBe('Detective Cóndor');
    expect(await cargarEstudiante('NO-EXISTE-1')).toBeNull();
  });

  it('migra los datos de localStorage (fase 3) y luego los borra', async () => {
    const datos = new Map<string, string>();
    const ls = {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
      removeItem: (k: string) => void datos.delete(k),
    };
    Object.defineProperty(globalThis, 'localStorage', { value: new Proxy(ls, { ownKeys: () => [...datos.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }), configurable: true });
    const e = crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0);
    datos.set('ddf:estudiantes', JSON.stringify({ [e.codigo]: e }));
    datos.set('ddf:actual', e.codigo);
    datos.set('ddf:diagnostico:IEPLT-11A-07', JSON.stringify({ itemIds: ['PS-D1-001'], indice: 0, resultados: [], terminado: false }));

    expect(await migrarDesdeLocalStorage()).toBe(1);
    expect(await todosLosEstudiantes()).toHaveLength(1);
    expect(await leerConfig('actual')).toBe('IEPLT-11A-07');
    expect(await leerConfig('diagnostico:IEPLT-11A-07')).toMatchObject({ indice: 0 });
    expect([...datos.keys()]).toEqual([]);
    expect(await migrarDesdeLocalStorage()).toBe(0);
  });
});

describe('PIN docente', () => {
  it('se crea, se verifica y no se guarda en claro', async () => {
    expect(await hayPin()).toBe(false);
    await crearPin('2468');
    expect(await hayPin()).toBe(true);
    expect(await verificarPin('2468')).toBe(true);
    expect(await verificarPin('1357')).toBe(false);
    expect(await leerConfig<string>('pin_docente')).not.toContain('2468');
  });

  it('rechaza PIN que no son de 4 a 8 dígitos', async () => {
    await expect(crearPin('12')).rejects.toThrow();
    await expect(crearPin('abcd')).rejects.toThrow();
  });
});
