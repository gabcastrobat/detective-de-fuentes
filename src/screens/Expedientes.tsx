import { Pantalla } from './Pantalla';
import { useJuego } from '../state/GameContext';
import { banco, expedientes } from '../data/banco';
import { siguienteExpediente } from '../engine/jefe';

export default function Expedientes() {
  const { estado, enfocarExpediente, nuevoCaso } = useJuego();
  const e = estado.estudiante!;
  const proximo = siguienteExpediente(expedientes, e.expedientesDesbloqueados);

  return (
    <Pantalla titulo="Expedientes">
      <p className="nota">
        Elige un expediente para investigar solo sus casos, o deja que la agencia los mezcle todos.
      </p>
      {estado.expedienteFoco && (
        <button className="boton boton--secundario" onClick={() => enfocarExpediente(null)}>
          Mezclar todos los expedientes abiertos
        </button>
      )}
      <ul className="expedientes">
        {expedientes.map((x) => {
          const abierto = e.expedientesDesbloqueados.includes(x.id);
          const items = banco.filter((i) => i.expediente === x.id);
          const vistos = items.filter((i) => e.historial[i.id]?.length);
          const intentos = items.flatMap((i) => e.historial[i.id] ?? []);
          const pct = intentos.length ? Math.round((100 * intentos.filter((t) => t.correcta).length) / intentos.length) : null;
          const enFoco = estado.expedienteFoco === x.id;
          return (
            <li key={x.id} className={`${abierto ? '' : 'bloqueado'} ${enFoco ? 'en-foco' : ''}`}>
              <h2>
                <span aria-hidden="true">{abierto ? '📂' : '🔒'}</span> {x.titulo}
                {!abierto && <span className="solo-lector"> (bloqueado)</span>}
              </h2>
              <p>{x.descripcion}</p>
              {abierto ? (
                <>
                  <small>
                    {vistos.length} de {items.length} casos investigados
                    {pct !== null && ` · ${pct}% de acierto`}
                  </small>
                  <button
                    className={`boton ${enFoco ? 'boton--secundario' : ''}`}
                    onClick={() => {
                      enfocarExpediente(x.id);
                      nuevoCaso(x.id);
                    }}
                  >
                    {enFoco ? 'Seguir investigando' : 'Investigar este expediente'}
                  </button>
                </>
              ) : (
                <small>
                  {proximo?.id === x.id
                    ? '🕵 Se abre al aprobar tu próximo interrogatorio final.'
                    : 'Se abre más adelante, aprobando interrogatorios finales.'}
                </small>
              )}
            </li>
          );
        })}
      </ul>
    </Pantalla>
  );
}
