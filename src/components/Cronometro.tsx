import { useEffect, useRef, useState } from 'react';

/**
 * Cuenta regresiva desde `inicioTs`. No se pausa si el estudiante sale de la pantalla:
 * el tiempo se calcula con la hora real. Llama a `alAgotarse` una sola vez.
 */
export function Cronometro({ inicioTs, segundos, alAgotarse }: { inicioTs: number; segundos: number; alAgotarse: () => void }) {
  const calcular = () => Math.max(0, segundos - Math.floor((Date.now() - inicioTs) / 1000));
  const [restante, setRestante] = useState(calcular);
  const avisado = useRef(false);
  const callback = useRef(alAgotarse);
  callback.current = alAgotarse;

  useEffect(() => {
    avisado.current = false;
    const tick = () => {
      const r = Math.max(0, segundos - Math.floor((Date.now() - inicioTs) / 1000));
      setRestante(r);
      if (r === 0 && !avisado.current) {
        avisado.current = true;
        callback.current();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [inicioTs, segundos]);

  const urgente = restante <= 15;
  // Para lectores de pantalla: solo avisos puntuales, no cada segundo.
  const aviso = [60, 30, 10].includes(restante) ? `Quedan ${restante} segundos` : '';

  return (
    <div className={`cronometro ${urgente ? 'cronometro--urgente' : ''}`}>
      <div className="cronometro__texto" aria-hidden="true">
        <span>⏱</span> {Math.floor(restante / 60)}:{String(restante % 60).padStart(2, '0')}
      </div>
      <div className="cronometro__pista" aria-hidden="true">
        <span style={{ width: `${(restante / segundos) * 100}%` }} />
      </div>
      <span className="solo-lector" role="status">
        {aviso}
      </span>
    </div>
  );
}
