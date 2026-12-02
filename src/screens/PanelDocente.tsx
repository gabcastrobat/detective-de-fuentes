import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pantalla } from './Pantalla';
import { Enlace, navegar } from '../router/router';
import { banco, erroresBanco } from '../data/banco';
import { COMPETENCIAS, DIVISIONES, type Estudiante, type EventoRegistro } from '../data/schema';
import { AccesoDocente } from '../components/AccesoDocente';
import { SeccionServidor } from '../components/SeccionServidor';
import { escribirConfig, leerConfig, todosLosEstudiantes, todosLosEventos } from '../storage/db';
import { META_MISION_POR_DEFECTO, fechaHoraLocal, progresoMision, resumirEstudiantes } from '../storage/resumen';
import { csvEventos, csvResumen, descargarCsv, type Separador } from '../storage/exportCsv';
import { bloquear } from '../storage/pin';

const CLAVE_META = 'meta_mision';
const fechaArchivo = () => fechaHoraLocal(Date.now()).slice(0, 10);

export default function PanelDocente() {
  return (
    <AccesoDocente>
      <Panel />
    </AccesoDocente>
  );
}

function Panel() {
  const [datos, setDatos] = useState<{ estudiantes: Estudiante[]; eventos: EventoRegistro[] } | null>(null);
  const [grupo, setGrupo] = useState('');
  const [meta, setMeta] = useState(META_MISION_POR_DEFECTO);
  const [separador, setSeparador] = useState<Separador>(';');

  const cargar = useCallback(async () => {
    const [estudiantes, eventos, metaGuardada] = await Promise.all([todosLosEstudiantes(), todosLosEventos(), leerConfig<number>(CLAVE_META)]);
    setDatos({ estudiantes, eventos });
    if (metaGuardada) setMeta(metaGuardada);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const resumen = useMemo(() => (datos ? resumirEstudiantes(datos.estudiantes, datos.eventos) : []), [datos]);
  const grupos = useMemo(() => [...new Set(resumen.map((r) => r.grupo))].sort(), [resumen]);
  const filas = grupo ? resumen.filter((r) => r.grupo === grupo) : resumen;
  const mision = datos ? progresoMision(datos.eventos, Date.now(), grupo || undefined) : null;
  const sinValidar = banco.filter((i) => !i.validadoPorDocente).length;

  const exportar = (tipo: 'eventos' | 'resumen') => {
    if (!datos) return;
    const sufijo = grupo ? `_${grupo}` : '';
    if (tipo === 'eventos') {
      const codigos = new Set(filas.map((r) => r.codigo));
      const eventos = grupo ? datos.eventos.filter((e) => codigos.has(e.codigo)) : datos.eventos;
      descargarCsv(`eventos${sufijo}_${fechaArchivo()}.csv`, csvEventos(eventos, separador));
    } else {
      descargarCsv(`resumen_estudiantes${sufijo}_${fechaArchivo()}.csv`, csvResumen(filas, separador));
    }
  };

  return (
    <Pantalla titulo="Panel docente" volver={false}>
      <div className="barra-acciones">
        <button className="boton boton--terciario" onClick={() => void cargar()}>
          ↻ Actualizar
        </button>
        <button
          className="boton boton--terciario"
          onClick={() => {
            bloquear();
            navegar('ingreso');
          }}
        >
          🔒 Bloquear panel
        </button>
      </div>

      {!datos ? (
        <p>Cargando datos…</p>
      ) : (
        <>
          <label className="campo-linea">
            Grupo
            <select value={grupo} onChange={(e) => setGrupo(e.target.value)} className="campo">
              <option value="">Todos ({resumen.length} estudiantes)</option>
              {grupos.map((g) => (
                <option key={g} value={g}>
                  {g} ({resumen.filter((r) => r.grupo === g).length})
                </option>
              ))}
            </select>
          </label>

          <section className="tarjeta" aria-labelledby="titulo-mision">
            <h2 id="titulo-mision">Misión del curso</h2>
            <p>
              {grupo ? `El grado ${grupo}` : 'Todos los grupos'} {mision!.casos === 1 ? 'resolvió' : 'resolvieron'}{' '}
              <strong>
                {mision!.casos} de {meta}
              </strong>{' '}
              casos esta semana.
            </p>
            <div className="barra-xp__pista" role="progressbar" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={mision!.casos}>
              <span style={{ width: `${Math.min(100, (100 * mision!.casos) / meta)}%` }} />
            </div>
            <label className="campo-linea campo-linea--pequeno">
              Meta semanal
              <input
                type="number"
                min={10}
                step={10}
                value={meta}
                className="campo campo--numero"
                onChange={(e) => {
                  const v = Math.max(1, Number(e.target.value) || 1);
                  setMeta(v);
                  void escribirConfig(CLAVE_META, v);
                }}
              />
            </label>
            <small className="nota">Cuenta desde el lunes a las 00:00 (hora de Colombia), con los datos de este dispositivo.</small>
          </section>

          <section aria-labelledby="titulo-estudiantes">
            <h2 id="titulo-estudiantes" className="subtitulo">
              Estudiantes
            </h2>
            {filas.length === 0 ? (
              <p className="nota">Todavía no hay estudiantes en este dispositivo.</p>
            ) : (
              <div className="tabla-panel" tabIndex={0} role="region" aria-label="Tabla de estudiantes (se puede desplazar)">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Estudiante</th>
                      <th scope="col">Niveles</th>
                      <th scope="col">XP</th>
                      <th scope="col">Casos</th>
                      {COMPETENCIAS.map((c) => (
                        <th key={c} scope="col" title={DIVISIONES[c].descripcion}>
                          % {c}
                        </th>
                      ))}
                      <th scope="col">Última vez</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((r) => (
                      <tr key={r.codigo}>
                        <th scope="row">
                          <span className="tabla-panel__codigo">{r.codigo}</span>
                          <small>{r.alias || '—'}</small>
                        </th>
                        <td>
                          {r.niveles ? (
                            COMPETENCIAS.map((c) => r.niveles![c]).join(' · ')
                          ) : (
                            '—'
                          )}
                          {!r.diagnosticoCompleto && <small>sin prueba de ingreso</small>}
                        </td>
                        <td>
                          {r.xp}
                          <small>{r.rango}</small>
                        </td>
                        <td>{r.respuestas}</td>
                        {COMPETENCIAS.map((c) => (
                          <td key={c} className={claseAcierto(r.porCompetencia[c].pct)}>
                            {r.porCompetencia[c].pct === null ? '—' : `${r.porCompetencia[c].pct}%`}
                            <small>
                              {r.porCompetencia[c].aciertos}/{r.porCompetencia[c].respuestas}
                            </small>
                          </td>
                        ))}
                        <td>{r.ultimaActividad ? fechaHoraLocal(r.ultimaActividad).slice(5, 16) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="nota">Niveles en orden PS · IAP · PRS. % = acierto por competencia (aciertos/respuestas).</p>
          </section>

          <section className="tarjeta" aria-labelledby="titulo-exportar">
            <h2 id="titulo-exportar">Exportar datos de investigación</h2>
            <p className="nota">
              {datos.eventos.length} eventos registrados en este dispositivo. Los archivos no incluyen nombres reales: solo
              códigos.
            </p>
            <fieldset>
              <legend>Separador</legend>
              <label className="opcion-linea">
                <input type="radio" name="sep" checked={separador === ';'} onChange={() => setSeparador(';')} /> Punto y coma
                (Excel en español)
              </label>
              <label className="opcion-linea">
                <input type="radio" name="sep" checked={separador === ','} onChange={() => setSeparador(',')} /> Coma (R,
                Python, Google Sheets)
              </label>
            </fieldset>
            <div className="pila pila--compacta">
              <button className="boton" onClick={() => exportar('eventos')}>
                ⬇ eventos.csv {grupo && `(grupo ${grupo})`}
              </button>
              <button className="boton boton--secundario" onClick={() => exportar('resumen')}>
                ⬇ resumen_estudiantes.csv {grupo && `(grupo ${grupo})`}
              </button>
            </div>
          </section>
          <SeccionServidor grupo={grupo} separador={separador} alSincronizar={() => void cargar()} />
        </>
      )}

      <section className="tarjeta">
        <h2>Banco de preguntas</h2>
        <p>
          <strong>{banco.length}</strong> ítems válidos · <strong>{sinValidar}</strong> pendientes de revisión docente
        </p>
        <p>
          <Enlace a="banco">Ver todos los ítems como los ve el estudiante →</Enlace>
        </p>
        {erroresBanco.length === 0 ? (
          <p className="ok">Sin errores en el banco.</p>
        ) : (
          <>
            <p className="error">{erroresBanco.length} error(es). Estos ítems no se usarán en el juego:</p>
            <ul className="errores">
              {erroresBanco.map((e, i) => (
                <li key={i}>
                  <code>{e.itemId}</code> · <code>{e.campo}</code>: {e.mensaje}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </Pantalla>
  );
}

function claseAcierto(pct: number | null): string {
  if (pct === null) return '';
  return pct >= 70 ? 'acierto-alto' : pct >= 40 ? 'acierto-medio' : 'acierto-bajo';
}
