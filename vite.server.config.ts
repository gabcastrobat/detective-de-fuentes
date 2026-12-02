/**
 * Compila el servidor de sincronización (server/) a un solo archivo para Node 24.
 * Reutiliza el código de CSV y resúmenes de src/ sin duplicarlo.
 */
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: 'server/index.ts',
    outDir: 'dist-server',
    target: 'node24',
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'servidor.mjs' } },
  },
});
