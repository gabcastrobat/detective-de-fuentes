/**
 * API mínima (SPEC fase 6). Sin framework: http de Node.
 *
 *   GET  /api/salud                      sin clave; para saber si el servidor está arriba
 *   POST /api/sincronizar                { dispositivoId, eventos[], estudiantes[] }  (máx. 1000 eventos)
 *   GET  /api/estado                     conteos
 *   GET  /api/eventos.csv                ?sep=;|,  &grupo=11A
 *   GET  /api/resumen_estudiantes.csv    ?sep=;|,  &grupo=11A
 *
 * Todo menos /api/salud pide `Authorization: Bearer <clave del colegio>`.
 */
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Estudiante, EventoRegistro } from '../src/data/schema';
import { csvEventos, csvResumen, type Separador } from '../src/storage/exportCsv';
import { resumirEstudiantes } from '../src/storage/resumen';
import type { Almacen } from './almacen';
import { validarEstudiante, validarEvento } from './validar';

export const MAX_EVENTOS_POR_LOTE = 1000;
const MAX_CUERPO = 5 * 1024 * 1024;

export interface OpcionesServidor {
  almacen: Almacen;
  clave: string;
  origenes: string[]; // ['*'] o lista de orígenes permitidos (la URL donde se publica la app)
  ahora?: () => number;
}

export interface RespuestaSincronizar {
  aceptados: string[]; // ids guardados (nuevos, actualizados o sin cambios): el dispositivo ya puede marcarlos
  rechazados: { id: string; motivo: string }[];
  nuevos: number;
  actualizados: number;
  sinCambios: number;
}

class ErrorHttp extends Error {
  constructor(
    readonly estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export function crearManejador({ almacen, clave, origenes, ahora = Date.now }: OpcionesServidor) {
  const claveBytes = Buffer.from(clave);
  const autorizado = (req: IncomingMessage) => {
    const recibido = Buffer.from((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
    return recibido.length === claveBytes.length && timingSafeEqual(recibido, claveBytes);
  };

  return async function manejar(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const origen = req.headers.origin;
    if (origen && (origenes.includes('*') || origenes.includes(origen))) {
      res.setHeader('Access-Control-Allow-Origin', origen);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();

    const url = new URL(req.url ?? '/', 'http://servidor');
    try {
      if (req.method === 'GET' && url.pathname === '/api/salud') return json(res, 200, { ok: true });
      if (!url.pathname.startsWith('/api/')) throw new ErrorHttp(404, 'No encontrado');
      if (!autorizado(req)) throw new ErrorHttp(401, 'Clave incorrecta');

      if (req.method === 'POST' && url.pathname === '/api/sincronizar') {
        const cuerpo = await leerJson(req);
        return json(res, 200, sincronizar(cuerpo));
      }
      if (req.method === 'GET' && url.pathname === '/api/estado') return json(res, 200, almacen.estado());
      if (req.method === 'GET' && (url.pathname === '/api/eventos.csv' || url.pathname === '/api/resumen_estudiantes.csv')) {
        const sep: Separador = url.searchParams.get('sep') === ',' ? ',' : ';';
        const grupo = url.searchParams.get('grupo') ?? '';
        const delGrupo = (codigo: string) => !grupo || codigo.split('-')[1] === grupo;
        const eventos = almacen.eventos().filter((e) => delGrupo(e.codigo));
        const csv =
          url.pathname === '/api/eventos.csv'
            ? csvEventos(eventos, sep)
            : csvResumen(resumirEstudiantes(almacen.estudiantes().filter((e) => delGrupo(e.codigo)), eventos), sep);
        const nombre = url.pathname.slice(5).replace('.csv', grupo ? `_${grupo}.csv` : '.csv');
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${nombre}"`,
          'Cache-Control': 'no-store',
        });
        return void res.end(csv);
      }
      throw new ErrorHttp(404, 'No encontrado');
    } catch (err) {
      if (err instanceof ErrorHttp) return json(res, err.estado, { error: err.message });
      console.error('[servidor]', err);
      return json(res, 500, { error: 'Error interno' });
    }
  };

  function sincronizar(cuerpo: unknown): RespuestaSincronizar {
    if (typeof cuerpo !== 'object' || cuerpo === null) throw new ErrorHttp(400, 'Cuerpo inválido');
    const { dispositivoId, eventos = [], estudiantes = [] } = cuerpo as Record<string, unknown>;
    if (!Array.isArray(eventos) || !Array.isArray(estudiantes)) throw new ErrorHttp(400, 'eventos y estudiantes deben ser listas');
    if (eventos.length > MAX_EVENTOS_POR_LOTE) throw new ErrorHttp(413, `Máximo ${MAX_EVENTOS_POR_LOTE} eventos por lote`);

    const validos: EventoRegistro[] = [];
    const rechazados: RespuestaSincronizar['rechazados'] = [];
    for (const raw of eventos) {
      const r = validarEvento(raw);
      if (r.ok) validos.push(r.evento);
      else rechazados.push({ id: r.id, motivo: r.motivo });
    }
    const fotos = estudiantes.flatMap((raw: unknown) => {
      const e = validarEstudiante(raw);
      const ultima = (raw as { ultimaActividad?: unknown })?.ultimaActividad;
      return e ? [{ estudiante: sinCamposDeEnvio(e), ultimaActividad: typeof ultima === 'number' ? ultima : 0 }] : [];
    });
    const dispositivo = typeof dispositivoId === 'string' ? dispositivoId.slice(0, 80) : '';
    const resultado = almacen.guardarLote(validos, fotos, dispositivo, ahora());
    return { aceptados: validos.map((e) => e.id), rechazados, ...resultado };
  }
}

const sinCamposDeEnvio = (e: Estudiante): Estudiante => {
  const { ultimaActividad: _omitir, ...resto } = e as Estudiante & { ultimaActividad?: number };
  return resto;
};

function json(res: ServerResponse, estado: number, cuerpo: unknown): void {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(cuerpo));
}

async function leerJson(req: IncomingMessage): Promise<unknown> {
  const partes: Buffer[] = [];
  let total = 0;
  for await (const parte of req) {
    total += (parte as Buffer).length;
    if (total > MAX_CUERPO) throw new ErrorHttp(413, 'Lote demasiado grande');
    partes.push(parte as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8'));
  } catch {
    throw new ErrorHttp(400, 'JSON inválido');
  }
}
