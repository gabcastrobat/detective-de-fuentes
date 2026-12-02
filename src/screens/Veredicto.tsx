import { Pantalla } from './Pantalla';
import { Enlace } from '../router/router';
import { useJuego } from '../state/GameContext';
import { DIVISIONES } from '../data/schema';
import { Fuente } from '../components/sources/Fuente';
import { INSIGNIAS } from '../engine/badges';
import { CASOS_PARA_JEFE } from '../engine/jefe';

/** "Pista 1: fíjate en…" → "Fíjate en…" */
const sinPrefijo = (p: string) => {
  const s = p.replace(/^Pista \d+:\s*/i, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export default function Veredicto() {
  const { estado, item, verExplicacion, siguiente } = useJuego();
  const v = estado.veredicto;

  if (!v) {
    return (
      <Pantalla titulo="Veredicto">
        <p>Todavía no has respondido ningún caso.</p>
        <Enlace a="cuartel">Ir al Cuartel</Enlace>
      </Pantalla>
    );
  }

  const it = item(v.itemId)!;
  const elegida = it.opciones.find((o) => o.id === v.respuesta)!;
  const correcta = it.opciones.find((o) => o.id === it.correcta)!;
  const division = DIVISIONES[it.competencia].nombre;
  const d = v.modo === 'diagnostico' ? estado.diagnostico : null;
  const xpTotal = v.puntaje.total + v.xpExplicacion;

  const textoSiguiente = d
    ? d.indice < d.itemIds.length
      ? `Siguiente caso (${d.indice + 1} de ${d.itemIds.length})`
      : 'Ver mis resultados'
    : 'Siguiente caso';

  return (
    <Pantalla titulo={v.correcta ? '¡Caso resuelto!' : 'Caso no resuelto'} volver={false}>
      <div className={`veredicto ${v.correcta ? 'veredicto--ok' : 'veredicto--error'}`} role="status">
        <span className="veredicto__icono" aria-hidden="true">
          {v.correcta ? '✔' : '✘'}
        </span>
        <div>
          <p className="veredicto__eleccion">
            Elegiste <strong>{elegida.id}</strong>: {elegida.texto}
          </p>
          {!v.correcta && <p className="veredicto__porque">{elegida.porQueNo}</p>}
        </div>
      </div>

      {!v.correcta && (
        <p className="veredicto__correcta">
          La respuesta correcta era <strong>{correcta.id}</strong>: {correcta.texto}
        </p>
      )}

      <section className="recompensas" aria-label="Recompensas">
        <p className="xp-ganado">
          +{xpTotal} XP
          {v.pistasUsadas > 0 && v.correcta && (
            <small> (con {v.pistasUsadas} {v.pistasUsadas === 1 ? 'pista' : 'pistas'})</small>
          )}
        </p>
        {v.puntaje.bonoRacha > 0 && (
          <p className="logro">
            🔥 ¡{v.puntaje.rachaDespues} casos seguidos! Bono de racha +{v.puntaje.bonoRacha} XP
          </p>
        )}
        {v.cambioNivel === 'subida' && (
          <p className="logro">
            ⬆ ¡Subiste a nivel {v.nivelDespues} en la {division}! Los casos serán un poco más retadores.
          </p>
        )}
        {v.cambioNivel === 'bajada' && (
          <p className="logro logro--suave">
            Bajas a nivel {v.nivelDespues} en la {division} para afianzar lo básico. ¡Ya volverás a subir!
          </p>
        )}
        {v.rangoDespues !== v.rangoAntes && <p className="logro">🎖 ¡Ascenso! Ahora eres {v.rangoDespues}.</p>}
        {v.modo === 'normal' && (estado.estudiante?.casosDesdeJefe ?? 0) === CASOS_PARA_JEFE && (
          <p className="logro">🕵 ¡Ya puedes presentar el interrogatorio final! Búscalo en el Cuartel.</p>
        )}
        {v.insigniasNuevas.map((id) => (
          <p key={id} className="logro">
            🏅 Nueva insignia: {INSIGNIAS.find((b) => b.id === id)?.nombre}
          </p>
        ))}
      </section>

      {v.explicacionAbierta ? (
        <section className="explicacion" aria-label="Explicación">
          <h2>Por qué {correcta.id} es la correcta</h2>
          <p>{it.explicacion}</p>
          <h3>Cómo leer esta fuente</h3>
          <ul>
            {it.pistas.map((p, i) => (
              <li key={i}>{sinPrefijo(p)}</li>
            ))}
          </ul>
          <details className="explicacion__fuente">
            <summary>Volver a ver la fuente</summary>
            <Fuente fuente={it.fuente} />
          </details>
        </section>
      ) : (
        <button className="boton boton--secundario" onClick={verExplicacion}>
          📖 Ver la explicación{!v.correcta && ' (+2 XP por aprender del error)'}
        </button>
      )}

      <nav className="pila">
        <button className="boton boton--grande" onClick={siguiente}>
          {textoSiguiente}
        </button>
        {!d && (
          <Enlace a="cuartel" className="boton boton--terciario">
            Volver al Cuartel
          </Enlace>
        )}
      </nav>
    </Pantalla>
  );
}
