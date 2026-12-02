import { Pantalla } from './Pantalla';
import { Enlace } from '../router/router';
import { useJuego } from '../state/GameContext';
import { COMPETENCIAS, DIVISIONES } from '../data/schema';
import { BarraNivel } from '../components/Indicadores';

export default function Diagnostico() {
  const { estado, iniciarDiagnostico } = useJuego();
  const e = estado.estudiante!;
  const d = estado.diagnostico;

  if (d?.terminado) {
    const aciertos = d.resultados.filter((r) => r.correcta).length;
    return (
      <Pantalla titulo="¡Bienvenido a la agencia!" volver={false}>
        <p>
          Resolviste <strong>{aciertos} de {d.resultados.length}</strong> casos de la prueba de ingreso. Con esto la agencia sabe
          por dónde empezar contigo: los casos se ajustarán a tu nivel en cada división.
        </p>
        <ul className="niveles">
          {COMPETENCIAS.map((c) => (
            <li key={c}>
              <BarraNivel competencia={c} nivel={e.niveles[c]} />
            </li>
          ))}
        </ul>
        <nav className="pila">
          <Enlace a="cuartel">Ir al Cuartel</Enlace>
        </nav>
      </Pantalla>
    );
  }

  if (e.diagnosticoCompleto) {
    return (
      <Pantalla titulo="Prueba de ingreso">
        <p>Ya presentaste la prueba de ingreso. Sigue resolviendo casos desde el Cuartel.</p>
        <nav className="pila">
          <Enlace a="cuartel">Ir al Cuartel</Enlace>
        </nav>
      </Pantalla>
    );
  }

  return (
    <Pantalla titulo="Prueba de ingreso a la agencia" volver={false}>
      <p className="saludo">
        <span aria-hidden="true">{e.avatar}</span> Hola, {e.alias}.
      </p>
      <p>
        Antes de recibir tus primeros expedientes, la agencia quiere conocer cómo lees las fuentes. Son{' '}
        <strong>9 casos cortos</strong>, 3 por cada división:
      </p>
      <ul className="divisiones">
        {COMPETENCIAS.map((c) => (
          <li key={c}>
            <span className="divisiones__nombre">{DIVISIONES[c].nombre}</span>
            <span className="divisiones__desc">{DIVISIONES[c].descripcion}</span>
          </li>
        ))}
      </ul>
      <p className="nota">
        No es un examen y no tiene nota. En esta prueba no hay pistas; después de cada caso verás si acertaste.
      </p>
      <nav className="pila">
        {d ? (
          <Enlace a={estado.veredicto ? 'veredicto' : 'caso'}>
            Continuar la prueba (caso {Math.min(d.indice + 1, d.itemIds.length)} de {d.itemIds.length})
          </Enlace>
        ) : (
          <button className="boton" onClick={iniciarDiagnostico}>
            Comenzar la prueba
          </button>
        )}
      </nav>
    </Pantalla>
  );
}
