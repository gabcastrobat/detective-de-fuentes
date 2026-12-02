/**
 * Plugin de Vite que genera `sw.js` al compilar (SPEC §10: 100 % offline).
 *
 * El service worker precarga TODO lo que produce el build (HTML, JS, CSS, banco de
 * preguntas incluido en el JS) y todo `public/` (manifest, íconos, imágenes de fuentes).
 * La versión es un hash del contenido: cualquier cambio crea una caché nueva y borra la vieja.
 * Sin dependencias: Workbox sería más pesado y aquí no hace falta.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

function listarArchivos(dir: string): string[] {
  let salida: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    salida = statSync(ruta).isDirectory() ? [...salida, ...listarArchivos(ruta)] : [...salida, ruta];
  }
  return salida;
}

export function serviceWorker(): Plugin {
  let publicDir = '';
  return {
    name: 'ddf-service-worker',
    apply: 'build',
    enforce: 'post', // después de que Vite emite index.html
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_opciones, bundle) {
      const hash = createHash('sha256');
      const archivos = new Set<string>(['index.html']);
      for (const [nombre, salida] of Object.entries(bundle)) {
        if (nombre.endsWith('.map')) continue;
        archivos.add(nombre);
        hash.update(nombre).update(salida.type === 'chunk' ? salida.code : salida.source);
      }
      if (publicDir) {
        for (const ruta of listarArchivos(publicDir)) {
          const rel = relative(publicDir, ruta).split(sep).join('/');
          archivos.add(rel);
          hash.update(rel).update(readFileSync(ruta));
        }
      }
      // El código del propio service worker también cuenta: si cambia, la caché se renueva.
      hash.update(plantilla('', []));
      const version = hash.digest('hex').slice(0, 12);
      const lista = ['./', ...[...archivos].sort().map((f) => `./${f}`)];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: plantilla(version, lista) });
    },
  };
}

function plantilla(version: string, archivos: string[]): string {
  return `// Generado al compilar (build/serviceWorker.ts). No editar a mano.
const VERSION = ${JSON.stringify(version)};
const CACHE = 'ddf-' + VERSION;
const ARCHIVOS = ${JSON.stringify(archivos, null, 2)};

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ARCHIVOS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c.startsWith('ddf-') && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== self.location.origin) return;
  // Navegación: siempre la app (rutas con #, así que basta index.html). Primero la caché: funciona en modo avión.
  if (peticion.mode === 'navigate') {
    const indice = new URL('./index.html', self.registration.scope).href;
    evento.respondWith(caches.match(indice, { cacheName: CACHE, ignoreVary: true }).then((r) => r || fetch(peticion)));
    return;
  }
  evento.respondWith(caches.match(peticion, { cacheName: CACHE, ignoreVary: true }).then((r) => r || fetch(peticion)));
});
`;
}
