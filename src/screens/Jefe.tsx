import { useState } from 'react';
import { Pantalla } from './Pantalla';
import { Enlace } from '../router/router';
import { useJuego } from '../state/GameContext';
import { DIVISIONES, type IdOpcion } from '../data/schema';
import { Fuente } from '../components/sources/Fuente';
import { Cronometro } from '../components/Cronometro';
import { expedientes } from '../data/banco';
import { aciertosParaAprobar, CASOS_PARA_JEFE, PREGUNTAS_JEFE, SEGUNDOS_POR_PREGUNTA } from '../engine/jefe';
import type { Jefe as TJefe } from '../state/juego';

const tituloExpediente = (id: string | null) => expedientes.find((e) => e.id === id)?.titulo ?? '';

export default function Jefe() {
  const { estado } = useJuego();
  const j = estado.jefe;
  if (j && !j.terminado) return <Pregunta jefe={j} />;
  if (j?.terminado) return <Resultado jefe={j} />;
  return <Intro />;
}

function Intro() {
  const { estado, iniciarJefe } = useJuego();
  const e = estado.estudiante!;
  const disponible = e.diagnosticoCompleto && e.casosDesdeJefe >= CASOS_PARA_JEFE;
  const faltan = CASOS_PARA_JEFE - e.casosDesdeJefe;

  return (
    <Pantalla titulo="Interrogatorio final">
      <p>
        Un sospechoso clave llega a la agencia. Demuestra lo que has aprendido leyendo fuentes bajo presión, como en el
        simulacro de las Pruebas Saber.
      </p>
      <ul className="reglas">
        <li>
          <strong>{PREGUNTAS_JEFE} preguntas</strong> de tus divisiones, a tu nivel.
        </li>
        <li>
          <strong>{SEGUNDOS_POR_PREGUNTA} segundos</strong> por pregunta. Si se acaba el tiempo, cuenta como no resuelta.
        </li>
        <li>Sin pistas. Verás los resultados y las explicaciones al final.</li>
        <li>
          Aprueba con <strong>{aciertosParaAprobar(PREGUNTAS_JEFE)} de {PREGUNTAS_JEFE}</strong> para desbloquear un expediente
          nuevo. Si no lo logras, puedes volver a intentarlo.
        </li>
      </ul>
      {disponible ? (
        <button className="boton boton--grande" onClick={iniciarJefe}>
          🕵 Comenzar el interrogatorio
        </button>
      ) : (
        <div className="tarjeta">
          <p>
            Se habilita cada {CASOS_PARA_JEFE} casos. Te {faltan === 1 ? 'falta' : 'faltan'} <strong>{faltan}</strong>.
          </p>
          <div className="barra-xp__pista" role="progressbar" aria-valuemin={0} aria-valuemax={CASOS_PARA_JEFE} aria-valuenow={e.casosDesdeJefe}>
            <span style={{ width: `${(100 * e.casosDesdeJefe) / CASOS_PARA_JEFE}%` }} />
          </div>
        </div>
      )}
    </Pantalla>
  );
}

function Pregunta({ jefe }: { jefe: TJefe }) {
  const { item, responderJefe } = useJuego();
  const [eleccion, setEleccion] = useState<{ indice: number; opcion: IdOpcion } | null>(null);
  const it = item(jefe.itemIds[jefe.indice])!;
  const seleccion = eleccion?.indice === jefe.indice ? eleccion.opcion : null;

  return (
    <Pantalla titulo={`Interrogatorio · ${jefe.indice + 1} de ${jefe.itemIds.length}`} volver={false}>
      <Cronometro
        key={jefe.indice}
        inicioTs={jefe.inicioTs}
        segundos={SEGUNDOS_POR_PREGUNTA}
        alAgotarse={() => responderJefe(jefe.indice, null)}
      />
      <p className="etiquetas-caso">
        <span className="etiqueta">{DIVISIONES[it.competencia].nombre}</span>
        <span className="etiqueta" aria-label={`Dificultad ${it.dificultad} de 4`}>
          {'★'.repeat(it.dificultad)}
          <span className="apagado">{'★'.repeat(4 - it.dificultad)}</span>
        </span>
      </p>
      <Fuente fuente={it.fuente} />
      <form
        className="pregunta"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (seleccion) responderJefe(jefe.indice, seleccion);
        }}
      >
        <fieldset>
          <legend className="pregunta__enunciado">{it.enunciado}</legend>
          {it.opciones.map((o) => (
            <label key={o.id} className={`opcion ${seleccion === o.id ? 'opcion--elegida' : ''}`}>
              <input
                type="radio"
                name={`jefe-${jefe.indice}`}
                value={o.id}
                checked={seleccion === o.id}
                onChange={() => setEleccion({ indice: jefe.indice, opcion: o.id })}
              />
              <span className="opcion__letra" aria-hidden="true">
                {o.id}
              </span>
              <span className="opcion__texto">
                <span className="solo-lector">Opción {o.id}: </span>
                {o.texto}
              </span>
            </label>
          ))}
        </fieldset>
        <button className="boton boton--grande" type="submit" disabled={!seleccion}>
          {seleccion ? `Responder ${seleccion}` : 'Elige una opción'}
        </button>
      </form>
    </Pantalla>
  );
}

function Resultado({ jefe }: { jefe: TJefe }) {
  const { item, iniciarJefe, estado } = useJuego();
  const aciertos = jefe.respuestas.filter((r) => r.correcta).length;
  const xp = jefe.respuestas.reduce((s, r) => s + r.xp, 0);
  const necesarios = aciertosParaAprobar(jefe.respuestas.length);
  const puedeReintentar = !jefe.aprobado && (estado.estudiante?.casosDesdeJefe ?? 0) >= CASOS_PARA_JEFE;

  return (
    <Pantalla titulo={jefe.aprobado ? '¡Interrogatorio superado!' : 'El sospechoso se escapó…'} volver={false}>
      <div className={`veredicto ${jefe.aprobado ? 'veredicto--ok' : 'veredicto--error'}`} role="status">
        <span className="veredicto__icono" aria-hidden="true">
          {jefe.aprobado ? '🏆' : '🕵'}
        </span>
        <div>
          <p className="marcador-jefe">
            {aciertos} de {jefe.respuestas.length}
          </p>
          <p>
            {jefe.aprobado
              ? jefe.expedienteDesbloqueado
                ? `Desbloqueaste el ${tituloExpediente(jefe.expedienteDesbloqueado)}.`
                : 'Ya tienes todos los expedientes desbloqueados. ¡Gran trabajo!'
              : `Necesitabas ${necesarios}. Revisa las explicaciones y vuelve a intentarlo.`}
          </p>
        </div>
      </div>
      <p className="xp-ganado">+{xp} XP</p>

      <h2 className="subtitulo">Revisión del interrogatorio</h2>
      <ol className="revision-jefe">
        {jefe.respuestas.map((r, k) => {
          const it = item(r.itemId)!;
          const elegida = it.opciones.find((o) => o.id === r.respuesta);
          const correcta = it.opciones.find((o) => o.id === it.correcta)!;
          return (
            <li key={k} className={r.correcta ? 'rev-ok' : 'rev-error'}>
              <details open={!r.correcta}>
                <summary>
                  <span aria-hidden="true">{r.correcta ? '✔' : '✘'}</span> Pregunta {k + 1} · {DIVISIONES[it.competencia].nombre}
                  <span className="solo-lector">{r.correcta ? ' (correcta)' : ' (incorrecta)'}</span>
                </summary>
                <p className="pregunta__enunciado">{it.enunciado}</p>
                {elegida ? (
                  <p>
                    Elegiste <strong>{elegida.id}</strong>: {elegida.texto}
                    {!r.correcta && <span className="revision-jefe__porque"> {elegida.porQueNo}</span>}
                  </p>
                ) : (
                  <p>Se acabó el tiempo sin respuesta.</p>
                )}
                {!r.correcta && (
                  <p>
                    La correcta era <strong>{correcta.id}</strong>: {correcta.texto}
                  </p>
                )}
                <p className="revision-jefe__explicacion">{it.explicacion}</p>
                <details>
                  <summary>Ver la fuente</summary>
                  <Fuente fuente={it.fuente} />
                </details>
              </details>
            </li>
          );
        })}
      </ol>

      <nav className="pila">
        {puedeReintentar && (
          <button className="boton boton--grande" onClick={iniciarJefe}>
            Intentarlo de nuevo
          </button>
        )}
        {jefe.aprobado && jefe.expedienteDesbloqueado && (
          <Enlace a="expedientes" className="boton boton--grande">
            Abrir el nuevo expediente
          </Enlace>
        )}
        <Enlace a="cuartel" className="boton boton--secundario">
          Volver al Cuartel
        </Enlace>
      </nav>
    </Pantalla>
  );
}
