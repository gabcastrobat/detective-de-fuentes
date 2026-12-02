import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Pantalla } from '../screens/Pantalla';
import { Enlace } from '../router/router';
import { crearPin, estaDesbloqueado, hayPin, marcarDesbloqueado, PIN_REGEX, verificarPin } from '../storage/pin';

/** Protege las rutas del docente con un PIN. La primera vez pide crearlo. */
export function AccesoDocente({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<'cargando' | 'crear' | 'pedir' | 'abierto'>(estaDesbloqueado() ? 'abierto' : 'cargando');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (estado === 'cargando') hayPin().then((hay) => setEstado(hay ? 'pedir' : 'crear'));
  }, [estado]);

  if (estado === 'abierto') return <>{children}</>;
  if (estado === 'cargando') return <main className="pantalla cargando">Cargando…</main>;

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setError('');
    if (estado === 'crear') {
      if (!PIN_REGEX.test(pin)) return setError('El PIN debe tener entre 4 y 8 números.');
      if (pin !== pin2) return setError('Los dos PIN no coinciden.');
      await crearPin(pin);
    } else if (!(await verificarPin(pin))) {
      setPin('');
      return setError('PIN incorrecto.');
    }
    marcarDesbloqueado();
    setEstado('abierto');
  };

  return (
    <Pantalla titulo="Acceso docente" volver={false}>
      <form className="formulario" onSubmit={enviar} noValidate>
        {estado === 'crear' ? (
          <p>
            Es la primera vez que se abre el panel en este dispositivo. Crea un PIN de 4 a 8 números y guárdalo: sin él no se puede
            entrar al panel.
          </p>
        ) : (
          <p>Escribe el PIN del docente.</p>
        )}
        <label htmlFor="pin">PIN</label>
        <input
          id="pin"
          className="campo campo--pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
        {estado === 'crear' && (
          <>
            <label htmlFor="pin2">Repite el PIN</label>
            <input
              id="pin2"
              className="campo campo--pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin2}
              onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
            />
          </>
        )}
        <p className="error" role="alert">
          {error}
        </p>
        <button className="boton" type="submit">
          {estado === 'crear' ? 'Crear PIN y entrar' : 'Entrar'}
        </button>
      </form>
      <p className="pie">
        <Enlace a="ingreso" className="enlace-discreto">
          ← Volver al inicio
        </Enlace>
      </p>
    </Pantalla>
  );
}
