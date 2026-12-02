import { Pantalla } from './Pantalla';
import { useJuego } from '../state/GameContext';
import { progresoInsignias } from '../engine/badges';

const ICONOS: Record<string, string> = {
  'ojo-de-halcon': '🦅',
  'escucha-a-todos': '👂',
  'todo-esta-conectado': '🕸️',
  constitucional: '📜',
  'sin-rendirse': '💪',
  constante: '📅',
};

export default function Insignias() {
  const { estado } = useJuego();
  const e = estado.estudiante!;
  const lista = progresoInsignias(e.estadisticas, e.insignias);
  const ganadas = lista.filter((b) => b.obtenida).length;

  return (
    <Pantalla titulo="Insignias">
      <p className="nota">
        Tienes <strong>{ganadas}</strong> de {lista.length} insignias.
      </p>
      <ul className="insignias">
        {lista.map((b) => (
          <li key={b.id} className={b.obtenida ? 'obtenida' : ''}>
            <span className="insignias__icono" aria-hidden="true">
              {ICONOS[b.id] ?? '🏅'}
            </span>
            <div>
              <h2>
                {b.nombre}
                {b.obtenida && <span className="insignias__ok"> · ¡Obtenida!</span>}
              </h2>
              <p>{b.descripcion}</p>
              <div
                className="barra-xp__pista"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={b.meta}
                aria-valuenow={b.actual}
                aria-label={`${b.nombre}: ${b.actual} de ${b.meta}`}
              >
                <span style={{ width: `${(100 * b.actual) / b.meta}%` }} />
              </div>
              <small>
                {b.actual} / {b.meta}
              </small>
            </div>
          </li>
        ))}
      </ul>
    </Pantalla>
  );
}
