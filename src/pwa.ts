/**
 * PWA: registro del service worker y botón "Instalar".
 * `beforeinstallprompt` puede llegar antes de que React monte la pantalla, así que se
 * captura aquí y se avisa a quien esté suscrito.
 */
import { useSyncExternalStore } from 'react';

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pendiente: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export function iniciarPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // mostramos nuestro propio botón
    pendiente = e as EventoInstalar;
    avisar();
  });
  window.addEventListener('appinstalled', () => {
    pendiente = null;
    avisar();
  });
  // Solo en el build: en desarrollo el service worker estorbaría la recarga en caliente.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => console.error('[pwa] No se pudo registrar el service worker', err));
    });
  }
}

export function useInstalable(): (() => Promise<void>) | null {
  const evento = useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => pendiente,
  );
  if (!evento) return null;
  return async () => {
    await evento.prompt();
    await evento.userChoice;
    pendiente = null;
    avisar();
  };
}
