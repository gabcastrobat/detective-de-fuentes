/**
 * Almacén del servidor en SQLite (módulo node:sqlite, incluido en Node 24).
 *
 * Sin duplicados: el `id` del evento es la clave primaria y cada envío es un "upsert".
 * Reenviar un lote (reintento, respuesta perdida) no crea filas nuevas; si el evento cambió
 * en el dispositivo (p. ej. abrioExplicacion), se actualiza la misma fila.
 */
import { DatabaseSync } from 'node:sqlite';
import type { Estudiante, EventoRegistro } from '../src/data/schema';

export interface ResultadoLote {
  nuevos: number;
  actualizados: number;
  sinCambios: number;
}

export interface Almacen {
  guardarLote(eventos: EventoRegistro[], estudiantes: { estudiante: Estudiante; ultimaActividad: number }[], dispositivo: string, ahora: number): ResultadoLote;
  eventos(): EventoRegistro[];
  estudiantes(): Estudiante[];
  estado(): { eventos: number; estudiantes: number; dispositivos: number; ultimoRecibido: number | null };
  cerrar(): void;
}

export function abrirAlmacen(ruta: string): Almacen {
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS eventos (
      id TEXT PRIMARY KEY,
      codigo TEXT NOT NULL,
      ts INTEGER NOT NULL,
      datos TEXT NOT NULL,
      dispositivo TEXT,
      recibido_ts INTEGER NOT NULL,
      actualizado_ts INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS eventos_codigo ON eventos (codigo);
    CREATE INDEX IF NOT EXISTS eventos_ts ON eventos (ts);
    CREATE TABLE IF NOT EXISTS estudiantes (
      codigo TEXT PRIMARY KEY,
      datos TEXT NOT NULL,
      ultima_actividad INTEGER NOT NULL,
      recibido_ts INTEGER NOT NULL
    );
  `);

  const leer = db.prepare('SELECT datos FROM eventos WHERE id = ?');
  const insertar = db.prepare(
    'INSERT INTO eventos (id, codigo, ts, datos, dispositivo, recibido_ts, actualizado_ts) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const actualizar = db.prepare('UPDATE eventos SET codigo = ?, ts = ?, datos = ?, actualizado_ts = ? WHERE id = ?');
  // La foto del estudiante más reciente gana (por su última actividad registrada).
  const guardarEstudiante = db.prepare(`
    INSERT INTO estudiantes (codigo, datos, ultima_actividad, recibido_ts) VALUES (?, ?, ?, ?)
    ON CONFLICT(codigo) DO UPDATE SET datos = excluded.datos, ultima_actividad = excluded.ultima_actividad, recibido_ts = excluded.recibido_ts
    WHERE excluded.ultima_actividad >= estudiantes.ultima_actividad
  `);

  return {
    guardarLote(eventos, estudiantes, dispositivo, ahora) {
      const r: ResultadoLote = { nuevos: 0, actualizados: 0, sinCambios: 0 };
      db.exec('BEGIN');
      try {
        for (const e of eventos) {
          const datos = JSON.stringify(e);
          const previo = leer.get(e.id) as { datos: string } | undefined;
          if (!previo) {
            insertar.run(e.id, e.codigo, e.ts, datos, dispositivo, ahora, ahora);
            r.nuevos++;
          } else if (previo.datos !== datos) {
            actualizar.run(e.codigo, e.ts, datos, ahora, e.id);
            r.actualizados++;
          } else {
            r.sinCambios++;
          }
        }
        for (const { estudiante, ultimaActividad } of estudiantes) {
          guardarEstudiante.run(estudiante.codigo, JSON.stringify(estudiante), ultimaActividad, ahora);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return r;
    },
    eventos() {
      return (db.prepare('SELECT datos FROM eventos ORDER BY ts, id').all() as { datos: string }[]).map((f) => JSON.parse(f.datos));
    },
    estudiantes() {
      return (db.prepare('SELECT datos FROM estudiantes ORDER BY codigo').all() as { datos: string }[]).map((f) => JSON.parse(f.datos));
    },
    estado() {
      const f = db
        .prepare(
          `SELECT (SELECT COUNT(*) FROM eventos) AS eventos, (SELECT COUNT(*) FROM estudiantes) AS estudiantes,
                  (SELECT COUNT(DISTINCT dispositivo) FROM eventos) AS dispositivos, (SELECT MAX(actualizado_ts) FROM eventos) AS ultimo`,
        )
        .get() as { eventos: number; estudiantes: number; dispositivos: number; ultimo: number | null };
      return { eventos: f.eventos, estudiantes: f.estudiantes, dispositivos: f.dispositivos, ultimoRecibido: f.ultimo };
    },
    cerrar() {
      db.close();
    },
  };
}
