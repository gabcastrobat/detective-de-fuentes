import { Enlace } from '../router/router';
import { banco, expedientes } from '../data/banco';
import { COMPETENCIAS, DIVISIONES, type Fuente as TFuente } from '../data/schema';
import { Fuente } from '../components/sources/Fuente';
import { AccesoDocente } from '../components/AccesoDocente';

/** Ejemplos de los tipos de fuente que todavía no usa ningún ítem del banco. */
const MUESTRAS: TFuente[] = [
  {
    tipo: 'grafica',
    titulo: 'Muestra: producción de papa por año (toneladas)',
    contenido: null,
    datos: {
      forma: 'barras',
      etiquetas: ['2021', '2022', '2023', '2024'],
      series: [
        { nombre: 'Vereda A', valores: [120, 135, 110, 150] },
        { nombre: 'Vereda B', valores: [90, 80, 95, 105] },
      ],
    },
    imagen: null,
    referencia: 'Datos ficticios para probar el renderizador',
  },
  {
    tipo: 'imagen',
    titulo: 'Muestra: mapa de usos del suelo de un municipio',
    contenido:
      'Mapa ilustrativo: al norte, bosque y cultivos; al sur, potreros. Un río cruza el municipio de oeste a este y pasa cerca de la cabecera.',
    datos: null,
    imagen: '/img/fuentes/muestra-mapa-municipio.webp',
    referencia: 'Mapa ficticio para probar el renderizador',
  },
];

/** Vista para el docente: todos los ítems tal como los ve el estudiante, con la respuesta marcada. */
export default function VistaBanco() {
  // Muestra las respuestas: solo con el PIN del docente.
  return (
    <AccesoDocente>
      <Vista />
    </AccesoDocente>
  );
}

function Vista() {
  return (
    <main className="pantalla">
      <header className="pantalla__cabecera">
        <Enlace a="docente" className="enlace-volver">
          ← Panel docente
        </Enlace>
        <h1 tabIndex={-1}>Vista previa del banco</h1>
      </header>
      <p className="nota">
        {banco.length} ítems. Revisa cada uno y, cuando esté aprobado, cambia <code>validadoPorDocente</code> a <code>true</code>{' '}
        en su archivo JSON.
      </p>

      {COMPETENCIAS.map((c) => (
        <section key={c}>
          <h2 className="subtitulo">
            {DIVISIONES[c].nombre} · {DIVISIONES[c].descripcion}
          </h2>
          {banco
            .filter((i) => i.competencia === c)
            .sort((a, b) => a.dificultad - b.dificultad || a.id.localeCompare(b.id))
            .map((i) => (
              <article key={i.id} className="tarjeta item-previo">
                <p className="etiquetas-caso">
                  <code>{i.id}</code>
                  <span className="etiqueta">D{i.dificultad}</span>
                  <span className="etiqueta">{expedientes.find((e) => e.id === i.expediente)?.titulo}</span>
                  <span className={`etiqueta ${i.validadoPorDocente ? 'etiqueta--ok' : 'etiqueta--pendiente'}`}>
                    {i.validadoPorDocente ? 'Validado' : 'Sin validar'}
                  </span>
                </p>
                <Fuente fuente={i.fuente} />
                <p className="pregunta__enunciado">{i.enunciado}</p>
                <ol className="item-previo__opciones">
                  {i.opciones.map((o) => (
                    <li key={o.id} className={o.id === i.correcta ? 'correcta' : ''}>
                      <strong>{o.id}.</strong> {o.texto} {o.id === i.correcta && <span aria-label="respuesta correcta">✔</span>}
                      {o.porQueNo && <small>{o.porQueNo}</small>}
                    </li>
                  ))}
                </ol>
                <details>
                  <summary>Explicación y pistas</summary>
                  <p>{i.explicacion}</p>
                  <ul>
                    {i.pistas.map((p, k) => (
                      <li key={k}>{p}</li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
        </section>
      ))}

      <section>
        <h2 className="subtitulo">Muestras de renderizado</h2>
        <p className="nota">Tipos de fuente que todavía no usa ningún ítem del banco.</p>
        {MUESTRAS.map((f) => (
          <article key={f.titulo} className="tarjeta item-previo">
            <Fuente fuente={f} />
          </article>
        ))}
      </section>
    </main>
  );
}
