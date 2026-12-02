/**
 * Enrutador hash mínimo (sin dependencias). Usar hash (#/cuartel) evita que el
 * servidor tenga que conocer las rutas y funciona igual offline como PWA.
 */
import { useEffect, useState, type ReactNode } from 'react';

export const RUTAS = [
  'ingreso',
  'diagnostico',
  'cuartel',
  'caso',
  'veredicto',
  'jefe',
  'expedientes',
  'insignias',
  'docente',
  'banco',
] as const;
export type Ruta = (typeof RUTAS)[number];

/** Rutas que no requieren un estudiante con sesión iniciada. */
export const RUTAS_PUBLICAS: readonly Ruta[] = ['ingreso', 'docente', 'banco'];

const RUTA_INICIAL: Ruta = 'ingreso';

function leerRuta(): Ruta {
  const r = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return (RUTAS as readonly string[]).includes(r) ? (r as Ruta) : RUTA_INICIAL;
}

export function navegar(ruta: Ruta) {
  window.location.hash = `/${ruta}`;
}

export function useRuta(): Ruta {
  const [ruta, setRuta] = useState<Ruta>(leerRuta);
  useEffect(() => {
    const alCambiar = () => {
      setRuta(leerRuta());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);
  return ruta;
}

export function Enlace({ a, children, className = 'boton' }: { a: Ruta; children: ReactNode; className?: string }) {
  return (
    <a href={`#/${a}`} className={className}>
      {children}
    </a>
  );
}
