import { useId } from 'react';
import type { DatosGrafica } from '../../data/schema';
import { ejeBonito } from './escala';

/** Gráfica de barras o líneas en SVG propio (sin librerías). */
const ANCHO = 340;
const ALTO = 220;
const M = { izq: 40, der: 12, arr: 20, aba: 30 };
const AREA_W = ANCHO - M.izq - M.der;
const AREA_H = ALTO - M.arr - M.aba;
const MARCADORES = ['circulo', 'cuadrado', 'rombo', 'triangulo'] as const;

const formato = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

export function GraficaSVG({ datos, titulo }: { datos: DatosGrafica; titulo: string }) {
  const id = useId();
  const { forma, etiquetas, series, unidad = '' } = datos;
  // El eje empieza en 0 (las barras no deben exagerar diferencias). Valores negativos: no se esperan en el banco.
  const minimo = 0;
  const eje = ejeBonito(Math.max(...series.flatMap((s) => s.valores)));
  const rango = eje.tope;
  const y = (v: number) => M.arr + AREA_H - ((v - minimo) / rango) * AREA_H;
  const anchoGrupo = AREA_W / etiquetas.length;
  const xCentro = (i: number) => M.izq + anchoGrupo * (i + 0.5);
  const mostrarValores = etiquetas.length * series.length <= 16;
  const fmt = (v: number) => `${formato.format(v)}${unidad === '%' ? '%' : ''}`;

  const resumen = series
    .map((s) => `${s.nombre}: ${s.valores.map((v, i) => `${etiquetas[i]} ${fmt(v)}`).join(', ')}`)
    .join('. ');

  return (
    <div className="grafica">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="grafica__svg">
        <title id={`${id}-t`}>{titulo}</title>
        <desc id={`${id}-d`}>{resumen}</desc>

        {/* Eje Y con líneas guía */}
        {Array.from({ length: eje.divisiones + 1 }, (_, k) => {
          const v = eje.paso * k;
          return (
            <g key={k} className="grafica__guia">
              <line x1={M.izq} x2={ANCHO - M.der} y1={y(v)} y2={y(v)} />
              <text x={M.izq - 6} y={y(v)} dy="0.32em" textAnchor="end">
                {formato.format(v)}
              </text>
            </g>
          );
        })}
        {unidad && (
          <text x={4} y={10} className="grafica__unidad">
            {unidad}
          </text>
        )}

        {/* Etiquetas del eje X */}
        {etiquetas.map((e, i) => (
          <text key={e} x={xCentro(i)} y={ALTO - M.aba + 18} textAnchor="middle" className="grafica__etiqueta">
            {e}
          </text>
        ))}

        {forma === 'barras'
          ? series.map((s, si) => {
              const anchoBarra = Math.min(36, (anchoGrupo * 0.75) / series.length);
              return (
                <g key={s.nombre} className={`serie-${si}`}>
                  {s.valores.map((v, i) => {
                    const x = xCentro(i) - (anchoBarra * series.length) / 2 + si * anchoBarra;
                    const yTop = Math.min(y(v), y(0));
                    return (
                      <g key={i}>
                        <rect x={x + 1} y={yTop} width={anchoBarra - 2} height={Math.max(1, Math.abs(y(0) - y(v)))} rx={2} />
                        {mostrarValores && (
                          <text x={x + anchoBarra / 2} y={yTop - 4} textAnchor="middle" className="grafica__valor">
                            {fmt(v)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })
          : series.map((s, si) => {
              const puntos = s.valores.map((v, i) => [xCentro(i), y(v)] as const);
              return (
                <g key={s.nombre} className={`serie-${si}`}>
                  <polyline
                    points={puntos.map((p) => p.join(',')).join(' ')}
                    fill="none"
                    strokeWidth={2.5}
                    strokeDasharray={si % 2 === 1 ? '6 4' : undefined}
                  />
                  {puntos.map(([px, py], i) => (
                    <g key={i}>
                      <Marcador tipo={MARCADORES[si % MARCADORES.length]} x={px} y={py} />
                      {mostrarValores && (
                        <text x={px} y={si % 2 === 0 ? py - 9 : py + 17} textAnchor="middle" className="grafica__valor">
                          {fmt(s.valores[i])}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              );
            })}
      </svg>

      {series.length > 1 && (
        <ul className="grafica__leyenda" aria-hidden="true">
          {series.map((s, si) => (
            <li key={s.nombre} className={`serie-${si}`}>
              <svg width="26" height="12" viewBox="0 0 26 12">
                {forma === 'barras' ? (
                  <rect x="7" y="0" width="12" height="12" rx="2" />
                ) : (
                  <>
                    <line x1="0" x2="26" y1="6" y2="6" strokeWidth="2.5" strokeDasharray={si % 2 === 1 ? '6 4' : undefined} />
                    <Marcador tipo={MARCADORES[si % MARCADORES.length]} x={13} y={6} />
                  </>
                )}
              </svg>
              {s.nombre}
            </li>
          ))}
        </ul>
      )}

      {/* Los mismos datos como tabla para lectores de pantalla */}
      <table className="solo-lector">
        <caption>{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">—</th>
            {series.map((s) => (
              <th key={s.nombre} scope="col">
                {s.nombre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {etiquetas.map((e, i) => (
            <tr key={e}>
              <th scope="row">{e}</th>
              {series.map((s) => (
                <td key={s.nombre}>{fmt(s.valores[i])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Marcador({ tipo, x, y }: { tipo: (typeof MARCADORES)[number]; x: number; y: number }) {
  const r = 4.5;
  switch (tipo) {
    case 'circulo':
      return <circle cx={x} cy={y} r={r} className="grafica__marcador" />;
    case 'cuadrado':
      return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} className="grafica__marcador" />;
    case 'rombo':
      return <polygon points={`${x},${y - r - 1} ${x + r + 1},${y} ${x},${y + r + 1} ${x - r - 1},${y}`} className="grafica__marcador" />;
    case 'triangulo':
      return <polygon points={`${x},${y - r - 1} ${x + r + 1},${y + r} ${x - r - 1},${y + r}`} className="grafica__marcador" />;
  }
}
