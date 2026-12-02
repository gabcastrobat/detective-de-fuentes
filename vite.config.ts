/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { serviceWorker } from './build/serviceWorker.ts';

export default defineConfig({
  // Rutas relativas: la app funciona desde cualquier carpeta del servidor (p. ej. GitHub Pages).
  base: './',
  plugins: [react(), serviceWorker()],
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  test: { include: ['src/**/__tests__/**/*.test.ts', 'server/**/__tests__/**/*.test.ts'] },
});
