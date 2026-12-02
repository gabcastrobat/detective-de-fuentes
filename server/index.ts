/**
 * Arranque del servidor de sincronización.
 *
 * Variables de entorno:
 *   CLAVE_SYNC  (obligatoria) clave del colegio; la misma que el docente escribe en el panel
 *   PUERTO      (opcional, 8787)
 *   BASE_DATOS  (opcional, ./datos/detective.sqlite)
 *   ORIGENES    (opcional, "*") URL donde está publicada la app, p. ej. https://semillero.github.io
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname } from 'node:path';
import { abrirAlmacen } from './almacen';
import { crearManejador } from './app';

const clave = process.env.CLAVE_SYNC ?? '';
if (clave.length < 12) {
  console.error('Falta CLAVE_SYNC (mínimo 12 caracteres). Ejemplo: CLAVE_SYNC=una-clave-larga npm run servidor');
  process.exit(1);
}
const puerto = Number(process.env.PUERTO ?? 8787);
const ruta = process.env.BASE_DATOS ?? './datos/detective.sqlite';
const origenes = (process.env.ORIGENES ?? '*').split(',').map((o) => o.trim());

mkdirSync(dirname(ruta), { recursive: true });
const almacen = abrirAlmacen(ruta);
const servidor = createServer(crearManejador({ almacen, clave, origenes }));

servidor.listen(puerto, () => {
  console.log(`Servidor de Detective de Fuentes en http://localhost:${puerto} (base: ${ruta}, orígenes: ${origenes.join(', ')})`);
});

const cerrar = () => {
  servidor.close(() => {
    almacen.cerrar();
    process.exit(0);
  });
};
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
