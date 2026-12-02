import { useEffect, useRef, type ReactNode } from 'react';
import { Enlace } from '../router/router';

/**
 * Marco común de las pantallas. `volver` muestra un enlace al Cuartel.
 * Al cambiar de pantalla, el foco va al título (útil con lectores de pantalla).
 */
export function Pantalla({ titulo, children, volver = true }: { titulo: string; children: ReactNode; volver?: boolean }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    h1.current?.focus({ preventScroll: true });
  }, [titulo]);

  return (
    <main className="pantalla">
      <header className="pantalla__cabecera">
        {volver && (
          <Enlace a="cuartel" className="enlace-volver">
            ← Cuartel
          </Enlace>
        )}
        <h1 ref={h1} tabIndex={-1}>
          {titulo}
        </h1>
      </header>
      {children}
    </main>
  );
}

export function Pendiente({ fase, children }: { fase: number; children?: ReactNode }) {
  return (
    <p className="pendiente">
      <strong>En construcción (fase {fase}).</strong> {children}
    </p>
  );
}
