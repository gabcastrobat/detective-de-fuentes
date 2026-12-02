import { Pantalla } from './Pantalla';
import { Enlace } from '../router/router';
import { useJuego } from '../state/GameContext';
import { COMPETENCIAS } from '../data/schema';
import { BarraNivel, BarraXP } from '../components/Indicadores';
import { CASOS_PARA_JEFE } from '../engine/jefe';
import { expedientes } from '../data/banco';

export default function Cuartel() {
  const { estado, nuevoCaso, salir } = useJuego();
  const e = estado.estudiante!;
  const resueltos = estado.sesionRespondidos.length;
  const foco = expedientes.find((x) => x.id === estado.expedienteFoco);

  return (
    <Pantalla titulo="Cuartel" volver={false}>
      <section className="ficha" aria-label="Tu ficha de agente">
        <span className="ficha__avatar" aria-hidden="true">
          {e.avatar}
        </span>
        <div>
          <strong className="ficha__alias">{e.alias}</strong>
          <small>
            Código {e.codigo} · Grupo {e.grupo}
          </small>
        </div>
      </section>

      <BarraXP xp={e.xp} />

      <p className="racha" aria-live="polite">
        <span aria-hidden="true">🔥</span> Racha: <strong>{e.racha}</strong> {e.racha === 1 ? 'caso seguido' : 'casos seguidos'}
        {resueltos > 0 && (
          <span className="racha__sesion">
            {' '}
            · {resueltos} {resueltos === 1 ? 'caso' : 'casos'} en esta sesión
          </span>
        )}
      </p>

      <h2 className="subtitulo">Divisiones</h2>
      <ul className="niveles">
        {COMPETENCIAS.map((c) => (
          <li key={c}>
            <BarraNivel competencia={c} nivel={e.niveles[c]} />
          </li>
        ))}
      </ul>

      <nav className="pila">
        {e.diagnosticoCompleto ? (
          <>
            {estado.jefe && !estado.jefe.terminado ? (
              <Enlace a="jefe" className="boton boton--grande boton--jefe">
                🕵 Continuar el interrogatorio final
              </Enlace>
            ) : e.casosDesdeJefe >= CASOS_PARA_JEFE ? (
              <Enlace a="jefe" className="boton boton--grande boton--jefe">
                🕵 ¡Interrogatorio final disponible!
              </Enlace>
            ) : null}
            <button className="boton boton--grande" onClick={() => nuevoCaso()}>
              Nuevo caso
            </button>
            {foco && (
              <p className="foco">
                Investigando: <strong>{foco.titulo}</strong> ·{' '}
                <Enlace a="expedientes" className="enlace-discreto enlace-discreto--en-linea">
                  cambiar
                </Enlace>
              </p>
            )}
            {e.casosDesdeJefe < CASOS_PARA_JEFE && (
              <Enlace a="jefe" className="progreso-jefe">
                <span>🕵 Interrogatorio final</span>
                <span className="barra-xp__pista" aria-hidden="true">
                  <span style={{ width: `${(100 * e.casosDesdeJefe) / CASOS_PARA_JEFE}%` }} />
                </span>
                <small>
                  {e.casosDesdeJefe} de {CASOS_PARA_JEFE} casos
                </small>
              </Enlace>
            )}
          </>
        ) : (
          <Enlace a="diagnostico" className="boton boton--grande">
            Presentar la prueba de ingreso
          </Enlace>
        )}
        <div className="fila-botones">
          <Enlace a="expedientes" className="boton boton--secundario">
            Expedientes
          </Enlace>
          <Enlace a="insignias" className="boton boton--secundario">
            Insignias ({e.insignias.length})
          </Enlace>
        </div>
        <button className="boton boton--terciario" onClick={salir}>
          Cerrar sesión
        </button>
      </nav>
    </Pantalla>
  );
}
