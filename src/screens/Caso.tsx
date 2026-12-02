import { useState } from 'react';
import { Pantalla } from './Pantalla';
import { Enlace } from '../router/router';
import { useJuego } from '../state/GameContext';
import { DIVISIONES, type IdOpcion } from '../data/schema';
import { Fuente } from '../components/sources/Fuente';
import { expedientes } from '../data/banco';

const nombreExpediente = (id: string) => expedientes.find((e) => e.id === id)?.titulo ?? id;

export default function Caso() {
  const { estado, item, responder, usarPista, nuevoCaso } = useJuego();
  const [elegida, setElegida] = useState<IdOpcion | null>(null);
  const [casoDeLaEleccion, setCasoDeLaEleccion] = useState<string | null>(null);
  const caso = estado.caso;

  if (!caso || estado.veredicto) {
    return (
      <Pantalla titulo="Caso">
        {estado.veredicto ? (
          <Enlace a="veredicto">Ver el veredicto del último caso</Enlace>
        ) : (
          <>
            <p>No tienes un caso abierto.</p>
            <button className="boton" onClick={() => nuevoCaso()}>
              Abrir un caso nuevo
            </button>
          </>
        )}
      </Pantalla>
    );
  }

  const it = item(caso.itemId)!;
  const diag = caso.modo === 'diagnostico' ? estado.diagnostico : null;
  // La selección pertenece a un caso; al cambiar de caso se limpia.
  const seleccion = casoDeLaEleccion === caso.itemId + caso.inicioTs ? elegida : null;
  const elegir = (id: IdOpcion) => {
    setElegida(id);
    setCasoDeLaEleccion(caso.itemId + caso.inicioTs);
  };

  return (
    <Pantalla titulo={diag ? `Prueba de ingreso · caso ${diag.indice + 1} de ${diag.itemIds.length}` : 'Caso'} volver={!diag}>
      <p className="etiquetas-caso">
        <span className="etiqueta">{DIVISIONES[it.competencia].nombre}</span>
        <span className="etiqueta">{nombreExpediente(it.expediente)}</span>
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
          if (seleccion) responder(seleccion);
        }}
      >
        <fieldset>
          <legend className="pregunta__enunciado">{it.enunciado}</legend>
          {it.opciones.map((o) => (
            <label key={o.id} className={`opcion ${seleccion === o.id ? 'opcion--elegida' : ''}`}>
              <input type="radio" name="opcion" value={o.id} checked={seleccion === o.id} onChange={() => elegir(o.id)} />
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

        {caso.modo === 'normal' && (
          <section className="pistas" aria-label="Pistas">
            {it.pistas.slice(0, caso.pistasUsadas).map((p, i) => (
              <p key={i} className="pista" role="status">
                <span aria-hidden="true">🔎</span> {p}
              </p>
            ))}
            {caso.pistasUsadas < 2 && (
              <button type="button" className="boton boton--terciario" onClick={usarPista}>
                🔎 Pedir pista {caso.pistasUsadas + 1} de 2 <small>(el XP de este caso baja a la mitad)</small>
              </button>
            )}
          </section>
        )}

        <button className="boton boton--grande" type="submit" disabled={!seleccion}>
          {seleccion ? `Responder ${seleccion}` : 'Elige una opción'}
        </button>
      </form>
    </Pantalla>
  );
}
