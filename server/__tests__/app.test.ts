import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EventoRegistro } from '../../src/data/schema';
import { crearEstudiante } from '../../src/state/juego';
import { abrirAlmacen, type Almacen } from '../almacen';
import { crearManejador, type RespuestaSincronizar } from '../app';

const CLAVE = 'clave-de-prueba-123';
const T0 = Date.UTC(2026, 11, 2, 15);
let servidor: Server;
let almacen: Almacen;
let base: string;

beforeEach(async () => {
  almacen = abrirAlmacen(':memory:');
  servidor = createServer(crearManejador({ almacen, clave: CLAVE, origenes: ['https://app.ejemplo'], ahora: () => T0 }));
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
afterEach(async () => {
  await new Promise((ok) => servidor.close(ok));
  almacen.cerrar();
});

const ev = (n: number, extra: Partial<EventoRegistro> = {}): EventoRegistro => ({
  id: `ses-a-${n}`,
  ts: T0 + n,
  codigo: 'IEPLT-11A-07',
  sesionId: 'ses-a',
  evento: 'respuesta',
  itemId: 'PS-D2-001',
  competencia: 'PS',
  dificultad: 2,
  respuesta: 'B',
  correcta: true,
  abrioExplicacion: false,
  xpGanado: 15,
  ...extra,
});

async function enviar(cuerpo: unknown, clave = CLAVE): Promise<{ estado: number; datos: RespuestaSincronizar & { error?: string } }> {
  const r = await fetch(`${base}/api/sincronizar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return { estado: r.status, datos: await r.json() };
}

describe('sincronización sin duplicados', () => {
  it('guarda un lote y reenviarlo (reintento o respuesta perdida) no duplica', async () => {
    const lote = { dispositivoId: 'cel-1', eventos: [ev(1), ev(2), ev(3)], estudiantes: [] };
    const a = await enviar(lote);
    expect(a.estado).toBe(200);
    expect(a.datos).toMatchObject({ nuevos: 3, actualizados: 0, sinCambios: 0, aceptados: ['ses-a-1', 'ses-a-2', 'ses-a-3'] });
    const b = await enviar(lote);
    expect(b.datos).toMatchObject({ nuevos: 0, actualizados: 0, sinCambios: 3 });
    expect(almacen.estado().eventos).toBe(3);
  });

  it('un evento que cambió en el dispositivo (abrió la explicación) actualiza la misma fila', async () => {
    await enviar({ eventos: [ev(1, { correcta: false, xpGanado: 0 })] });
    const r = await enviar({ eventos: [ev(1, { correcta: false, xpGanado: 2, abrioExplicacion: true })] });
    expect(r.datos).toMatchObject({ nuevos: 0, actualizados: 1 });
    expect(almacen.eventos()).toEqual([expect.objectContaining({ id: 'ses-a-1', abrioExplicacion: true, xpGanado: 2 })]);
  });

  it('lotes de varios dispositivos se juntan; los ids nunca chocan', async () => {
    await enviar({ dispositivoId: 'cel-1', eventos: [ev(1)] });
    await enviar({ dispositivoId: 'cel-2', eventos: [{ ...ev(1), id: 'ses-b-1', sesionId: 'ses-b', codigo: 'IEPLT-11B-02' }] });
    expect(almacen.estado()).toMatchObject({ eventos: 2, dispositivos: 2 });
  });
});

describe('validación y seguridad', () => {
  it('sin la clave correcta responde 401 y no guarda nada', async () => {
    expect((await enviar({ eventos: [ev(1)] }, 'otra-clave-cualquiera')).estado).toBe(401);
    expect((await fetch(`${base}/api/estado`)).status).toBe(401);
    expect(almacen.estado().eventos).toBe(0);
  });

  it('/api/salud no pide clave', async () => {
    expect(await (await fetch(`${base}/api/salud`)).json()).toEqual({ ok: true });
  });

  it('rechaza eventos mal formados uno por uno y acepta el resto', async () => {
    const r = await enviar({
      eventos: [ev(1), { ...ev(2), codigo: 'Juan Pérez' }, { ...ev(3), evento: 'hackeo' }, { ...ev(4), ts: 'ayer' }, 'basura'],
    });
    expect(r.datos.aceptados).toEqual(['ses-a-1']);
    expect(r.datos.rechazados.map((x) => x.motivo)).toEqual(['código inválido', 'tipo de evento desconocido', 'ts inválido', 'no es un objeto']);
  });

  it('descarta campos que no son del registro', async () => {
    await enviar({ eventos: [{ ...ev(1), _rev: 3, _pendiente: 1, nombreReal: 'X' }] });
    expect(Object.keys(almacen.eventos()[0])).not.toEqual(expect.arrayContaining(['_rev', '_pendiente', 'nombreReal']));
  });

  it('limita el tamaño del lote', async () => {
    const r = await enviar({ eventos: Array.from({ length: 1001 }, (_, k) => ev(k)) });
    expect(r.estado).toBe(413);
  });

  it('CORS solo para los orígenes configurados', async () => {
    const ok = await fetch(`${base}/api/salud`, { headers: { Origin: 'https://app.ejemplo' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.ejemplo');
    const otro = await fetch(`${base}/api/salud`, { headers: { Origin: 'https://otro.sitio' } });
    expect(otro.headers.get('access-control-allow-origin')).toBeNull();
    const pre = await fetch(`${base}/api/sincronizar`, { method: 'OPTIONS', headers: { Origin: 'https://app.ejemplo' } });
    expect(pre.status).toBe(204);
  });
});

describe('estudiantes y CSV consolidados', () => {
  it('guarda la foto más reciente de cada estudiante', async () => {
    const e = crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0);
    await enviar({ estudiantes: [{ ...e, xp: 100, ultimaActividad: T0 + 100 }] });
    await enviar({ estudiantes: [{ ...e, xp: 50, ultimaActividad: T0 + 50 }] }); // foto vieja de otro celular
    expect(almacen.estudiantes()[0]).toMatchObject({ xp: 100 });
    expect(almacen.estudiantes()[0]).not.toHaveProperty('ultimaActividad');
  });

  it('sirve eventos.csv y resumen_estudiantes.csv con BOM, filtrables por grupo', async () => {
    await enviar({
      eventos: [ev(1), { ...ev(2), id: 'x-1', codigo: 'IEPLT-11B-02' }],
      estudiantes: [{ ...crearEstudiante('IEPLT-11A-07', 'Detective Cóndor', '🦅', T0), ultimaActividad: T0 }],
    });
    const h = { Authorization: `Bearer ${CLAVE}` };
    const todos = await fetch(`${base}/api/eventos.csv`, { headers: h });
    expect(todos.headers.get('content-type')).toContain('text/csv');
    const bytes = new Uint8Array(await todos.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes).trim().split('\r\n')).toHaveLength(3);
    const grupo = await (await fetch(`${base}/api/eventos.csv?grupo=11A`, { headers: h })).text();
    expect(grupo.trim().split('\r\n')).toHaveLength(2);
    const resumen = await (await fetch(`${base}/api/resumen_estudiantes.csv?sep=,`, { headers: h })).text();
    expect(resumen).toContain('IEPLT-11A-07,Detective Cóndor,11A');
  });
});
