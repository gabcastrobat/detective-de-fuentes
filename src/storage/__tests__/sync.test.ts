import 'fake-indexeddb/auto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EventoRegistro } from '../../data/schema';
import { crearEstudiante } from '../../state/juego';
import { abrirAlmacen, type Almacen } from '../../../server/almacen';
import { crearManejador } from '../../../server/app';
import { aplicarOps, cerrarDB, contarPendientes, guardarEstudiante, NOMBRE_DB, todosLosEventos, type OpRegistro } from '../db';
import { guardarConfigSync, leerEstadoSync, sincronizar, TAMANO_LOTE } from '../sync';

const CLAVE = 'clave-de-prueba-123';
const T0 = Date.UTC(2026, 11, 2, 15);
let servidor: Server;
let almacen: Almacen;
let url: string;

const ev = (n: number, extra: Partial<EventoRegistro> = {}): EventoRegistro => ({
  id: `ses-1-${n}`,
  ts: T0 + n * 1000,
  codigo: 'IEPLT-11A-07',
  sesionId: 'ses-1',
  evento: 'respuesta',
  itemId: 'PS-D2-001',
  correcta: false,
  abrioExplicacion: false,
  xpGanado: 0,
  ...extra,
});
const nuevo = (e: EventoRegistro): OpRegistro => ({ clave: e.id, op: 'nuevo', evento: e });
const actualizar = (id: string, cambios: Partial<EventoRegistro>): OpRegistro => ({ clave: `u-${id}`, op: 'actualizar', id, cambios });

async function borrarDB() {
  await cerrarDB();
  await new Promise<void>((ok, mal) => {
    const r = indexedDB.deleteDatabase(NOMBRE_DB);
    r.onsuccess = () => ok();
    r.onerror = () => mal(r.error);
  });
}

async function encenderServidor(puerto = 0) {
  servidor = createServer(crearManejador({ almacen, clave: CLAVE, origenes: ['*'] }));
  await new Promise<void>((ok) => servidor.listen(puerto, '127.0.0.1', ok));
  return (servidor.address() as AddressInfo).port;
}
const apagarServidor = () => new Promise((ok) => servidor.close(ok));

beforeEach(async () => {
  await borrarDB();
  almacen = abrirAlmacen(':memory:');
  const puerto = await encenderServidor();
  url = `http://127.0.0.1:${puerto}`;
  await guardarConfigSync({ url: `${url}/`, clave: CLAVE });
  await guardarEstudiante(crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0));
});
afterEach(async () => {
  if (servidor.listening) await apagarServidor();
  almacen.cerrar();
});

describe('sin configurar', () => {
  it('no hace nada si el docente no configuró un servidor', async () => {
    await guardarConfigSync(null);
    await aplicarOps([nuevo(ev(1))]);
    expect(await sincronizar()).toEqual({ estado: 'sin_configurar' });
    expect(await contarPendientes()).toBe(1);
  });
});

describe('eventos creados sin conexión llegan al servidor sin duplicarse', () => {
  it('sin servidor quedan pendientes; al volver la conexión llegan todos, una sola vez', async () => {
    const puerto = Number(new URL(url).port);
    await apagarServidor(); // "modo avión"
    await aplicarOps(Array.from({ length: 30 }, (_, k) => nuevo(ev(k))));

    const fallo = await sincronizar();
    expect(fallo).toMatchObject({ estado: 'error', enviados: 0, pendientes: 30 });
    expect((await leerEstadoSync()).ultimoError).toBeTruthy();
    expect(almacen.estado().eventos).toBe(0);

    await encenderServidor(puerto); // vuelve la señal
    expect(await sincronizar()).toMatchObject({ estado: 'ok', enviados: 30, pendientes: 0 });
    expect(almacen.estado().eventos).toBe(30);

    expect(await sincronizar()).toMatchObject({ estado: 'ok', enviados: 0, pendientes: 0 });
    expect(almacen.estado().eventos).toBe(30);
    expect(almacen.eventos().map((e) => e.id).sort()).toEqual((await todosLosEventos()).map((e) => e.id).sort());
  });

  it('si se pierde la respuesta del servidor, el reenvío no duplica', async () => {
    await aplicarOps([nuevo(ev(1)), nuevo(ev(2))]);
    // El servidor guarda, pero la respuesta nunca llega al celular.
    const fetchQuePierdeRespuesta: typeof fetch = async (u, init) => {
      await fetch(u, init);
      throw new TypeError('Failed to fetch');
    };
    expect(await sincronizar({ fetch: fetchQuePierdeRespuesta })).toMatchObject({ estado: 'error', pendientes: 2 });
    expect(almacen.estado().eventos).toBe(2);

    expect(await sincronizar()).toMatchObject({ estado: 'ok', enviados: 2, pendientes: 0 });
    expect(almacen.estado().eventos).toBe(2);
  });

  it('un evento que cambia después de enviado (abrió la explicación) se reenvía y actualiza la misma fila', async () => {
    await aplicarOps([nuevo(ev(1))]);
    await sincronizar();
    await aplicarOps([actualizar('ses-1-1', { abrioExplicacion: true, xpGanado: 2 })]);
    expect(await contarPendientes()).toBe(1);
    await sincronizar();
    expect(almacen.estado().eventos).toBe(1);
    expect(almacen.eventos()[0]).toMatchObject({ abrioExplicacion: true, xpGanado: 2 });
  });

  it('si el evento cambia mientras se envía, no se marca: la versión nueva sale en la siguiente ronda', async () => {
    await aplicarOps([nuevo(ev(1))]);
    const fetchConCambioEnCurso: typeof fetch = async (u, init) => {
      const r = await fetch(u, init);
      await aplicarOps([actualizar('ses-1-1', { abrioExplicacion: true, xpGanado: 2 })]);
      return r;
    };
    await sincronizar({ fetch: fetchConCambioEnCurso });
    expect(await contarPendientes()).toBe(1);
    expect(almacen.eventos()[0].abrioExplicacion).toBe(false);
    await sincronizar();
    expect(await contarPendientes()).toBe(0);
    expect(almacen.eventos()[0].abrioExplicacion).toBe(true);
  });

  it('reescribir un evento idéntico no lo vuelve a marcar como pendiente', async () => {
    await aplicarOps([nuevo(ev(1))]);
    await sincronizar();
    await aplicarOps([nuevo(ev(1))]);
    expect(await contarPendientes()).toBe(0);
  });

  it('envía en lotes cuando hay muchos eventos', async () => {
    const total = TAMANO_LOTE * 2 + 17;
    await aplicarOps(Array.from({ length: total }, (_, k) => nuevo(ev(k))));
    let llamadas = 0;
    const contar: typeof fetch = (u, init) => {
      llamadas++;
      return fetch(u, init);
    };
    expect(await sincronizar({ fetch: contar })).toMatchObject({ estado: 'ok', enviados: total, pendientes: 0 });
    expect(llamadas).toBe(3);
    expect(almacen.estado().eventos).toBe(total);
  });

  it('dos sincronizaciones al mismo tiempo comparten la misma ronda', async () => {
    await aplicarOps([nuevo(ev(1))]);
    const [a, b] = await Promise.all([sincronizar(), sincronizar()]);
    expect(a).toBe(b);
    expect(almacen.estado().eventos).toBe(1);
  });
});

describe('otros casos', () => {
  it('envía la foto del estudiante y no manda los campos de control', async () => {
    await aplicarOps([nuevo(ev(1))]);
    await sincronizar();
    expect(almacen.estudiantes()[0]).toMatchObject({ codigo: 'IEPLT-11A-07', alias: 'Detective Cóndor' });
    expect(almacen.eventos()[0]).not.toHaveProperty('_rev');
  });

  it('un evento que el servidor rechaza no se reenvía para siempre', async () => {
    await aplicarOps([nuevo({ ...ev(1), evento: 'raro' as EventoRegistro['evento'] }), nuevo(ev(2))]);
    expect(await sincronizar()).toMatchObject({ estado: 'ok', enviados: 1, rechazados: 1, pendientes: 0 });
    expect(await todosLosEventos()).toHaveLength(2); // sigue en el dispositivo (y en su CSV)
  });

  it('una clave incorrecta deja todo pendiente y lo informa', async () => {
    await guardarConfigSync({ url, clave: 'clave-equivocada-000' });
    await aplicarOps([nuevo(ev(1))]);
    expect(await sincronizar()).toMatchObject({ estado: 'error', error: 'Clave del servidor incorrecta', pendientes: 1 });
  });

  it('la base de la fase 4 (versión 1) se actualiza y sus eventos quedan pendientes de enviar', async () => {
    await borrarDB();
    const v1 = await openDB(NOMBRE_DB, 1, {
      upgrade(b) {
        b.createObjectStore('estudiantes', { keyPath: 'codigo' });
        const s = b.createObjectStore('eventos', { keyPath: 'id' });
        s.createIndex('porCodigo', 'codigo');
        s.createIndex('porSesion', 'sesionId');
        s.createIndex('porTs', 'ts');
        b.createObjectStore('config');
      },
    });
    await v1.put('eventos', ev(1));
    await v1.put('eventos', ev(2));
    await v1.put('config', { url, clave: CLAVE }, 'sync');
    v1.close();

    expect(await contarPendientes()).toBe(2);
    expect(await sincronizar()).toMatchObject({ estado: 'ok', enviados: 2, pendientes: 0 });
  });
});
