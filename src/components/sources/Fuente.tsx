/**
 * Renderizadores de fuente (SPEC §6) y el despachador <Fuente>.
 * La gráfica vive en su propio archivo por tamaño.
 */
import type { DatosGrafica, DatosTabla, EventoLinea, Fuente as TFuente, Testimonio } from '../../data/schema';
import { GraficaSVG } from './GraficaSVG';

export function Texto({ contenido }: { contenido: string }) {
  return (
    <blockquote className="fuente-texto">
      {contenido.split(/\n+/).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </blockquote>
  );
}

export function Tabla({ datos }: { datos: DatosTabla }) {
  return (
    <div className="fuente-tabla" tabIndex={0} role="region" aria-label="Tabla de datos (se puede desplazar)">
      <table>
        <thead>
          <tr>
            {datos.columnas.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {datos.filas.map((fila, i) => (
            <tr key={i}>
              {fila.map((celda, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {celda}
                  </th>
                ) : (
                  <td key={j}>{celda}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Testimonios({ datos }: { datos: Testimonio[] }) {
  return (
    <ul className="fuente-testimonios">
      {datos.map((t) => (
        <li key={t.actor}>
          <span className="fuente-testimonios__actor">{t.actor}</span>
          <q>{t.cita}</q>
        </li>
      ))}
    </ul>
  );
}

export function Imagen({ ruta, descripcion }: { ruta: string; descripcion: string }) {
  const src = `${import.meta.env.BASE_URL}${ruta.replace(/^\//, '')}`;
  return <img className="fuente-imagen" src={src} alt={descripcion} loading="lazy" decoding="async" />;
}

export function LineaTiempo({ datos }: { datos: EventoLinea[] }) {
  return (
    <ol className="fuente-linea">
      {datos.map((e, i) => (
        <li key={i}>
          <span className="fuente-linea__fecha">{e.fecha}</span>
          <span>{e.evento}</span>
        </li>
      ))}
    </ol>
  );
}

/** Marco común: título, contenido según el tipo y referencia. */
export function Fuente({ fuente }: { fuente: TFuente }) {
  return (
    <figure className="fuente">
      <figcaption className="fuente__titulo">{fuente.titulo}</figcaption>
      <CuerpoFuente fuente={fuente} />
      {fuente.referencia && <small className="fuente__referencia">Fuente: {fuente.referencia}</small>}
    </figure>
  );
}

function CuerpoFuente({ fuente: f }: { fuente: TFuente }) {
  switch (f.tipo) {
    case 'texto':
      return <Texto contenido={f.contenido ?? ''} />;
    case 'tabla':
      return <Tabla datos={f.datos as DatosTabla} />;
    case 'grafica':
      return <GraficaSVG datos={f.datos as DatosGrafica} titulo={f.titulo} />;
    case 'testimonios':
      return <Testimonios datos={f.datos as Testimonio[]} />;
    case 'imagen':
      return <Imagen ruta={f.imagen ?? ''} descripcion={f.contenido ?? f.titulo} />;
    case 'linea_tiempo':
      return <LineaTiempo datos={f.datos as EventoLinea[]} />;
  }
}
