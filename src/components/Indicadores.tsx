import { DIVISIONES, type Competencia, type Nivel } from '../data/schema';
import { progresoRango } from '../engine/scoring';

const NOMBRE_NIVEL: Record<Nivel, string> = { 1: 'Nivel 1', 2: 'Nivel 2', 3: 'Nivel 3', 4: 'Nivel 4' };

/** Barra de 4 segmentos para el nivel de una división. */
export function BarraNivel({ competencia, nivel }: { competencia: Competencia; nivel: Nivel }) {
  return (
    <div className="barra-nivel">
      <div className="barra-nivel__cabecera">
        <span className="barra-nivel__division">{DIVISIONES[competencia].nombre}</span>
        <span className="barra-nivel__valor">{NOMBRE_NIVEL[nivel]}</span>
      </div>
      <div className="barra-nivel__segmentos" role="meter" aria-valuemin={1} aria-valuemax={4} aria-valuenow={nivel} aria-label={`${DIVISIONES[competencia].nombre}: nivel ${nivel} de 4`}>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={n <= nivel ? 'lleno' : ''} />
        ))}
      </div>
      <small className="barra-nivel__desc">{DIVISIONES[competencia].descripcion}</small>
    </div>
  );
}

/** Rango + barra de XP hacia el siguiente rango. */
export function BarraXP({ xp }: { xp: number }) {
  const p = progresoRango(xp);
  return (
    <div className="barra-xp">
      <div className="barra-xp__cabecera">
        <strong className="barra-xp__rango">{p.rango}</strong>
        <span>{xp} XP</span>
      </div>
      <div
        className="barra-xp__pista"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(p.fraccion * 100)}
        aria-label={p.siguiente ? `Progreso hacia ${p.siguiente}` : 'Rango máximo'}
      >
        <span style={{ width: `${Math.round(p.fraccion * 100)}%` }} />
      </div>
      <small>{p.siguiente ? `Faltan ${p.xpParaSiguiente} XP para ${p.siguiente}` : 'Rango máximo de la agencia'}</small>
    </div>
  );
}
