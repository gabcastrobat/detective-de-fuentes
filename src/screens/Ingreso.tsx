import { useState, type FormEvent } from 'react';
import { Pantalla } from './Pantalla';
import { Enlace } from '../router/router';
import { useJuego } from '../state/GameContext';
import { cargarEstudiante } from '../storage/db';
import { useInstalable } from '../pwa';
import { CODIGO_REGEX, normalizarCodigo } from '../state/juego';

/** Alias y avatares cerrados: así nadie escribe su nombre real (Ley 1581). */
export const ALIAS = [
  'Cóndor', 'Jaguar', 'Colibrí', 'Oso de anteojos', 'Tucán', 'Danta',
  'Búho', 'Puma', 'Guacamaya', 'Tigrillo', 'Zorro', 'Mono aullador',
].map((a) => `Detective ${a}`);
export const AVATARES = ['🦅', '🐆', '🐦', '🐻', '🦜', '🦉', '🦊', '🐒'];

export default function Ingreso() {
  const { ingresar } = useJuego();
  const instalar = useInstalable();
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [nuevo, setNuevo] = useState(false); // paso 2: elegir alias y avatar
  const [alias, setAlias] = useState('');
  const [avatar, setAvatar] = useState('');

  const [ocupado, setOcupado] = useState(false);

  const enviarCodigo = async (ev: FormEvent) => {
    ev.preventDefault();
    const c = normalizarCodigo(codigo);
    if (!CODIGO_REGEX.test(c)) {
      setError('Ese código no tiene el formato correcto. Revísalo con tu docente (ejemplo: IEPLT-11A-07).');
      return;
    }
    setCodigo(c);
    setError('');
    setOcupado(true);
    try {
      if (await cargarEstudiante(c)) await ingresar(c);
      else setNuevo(true);
    } finally {
      setOcupado(false);
    }
  };

  const crearPerfil = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!alias || !avatar) {
      setError('Elige un alias y un avatar para continuar.');
      return;
    }
    setOcupado(true);
    await ingresar(codigo, { alias, avatar });
  };

  return (
    <Pantalla titulo="Detective de Fuentes" volver={false}>
      <p className="lema">Agencia de investigación de Ciencias Sociales</p>

      {!nuevo ? (
        <form onSubmit={enviarCodigo} className="formulario" noValidate>
          <label htmlFor="codigo">Tu código de agente</label>
          <input
            id="codigo"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="IEPLT-11A-07"
            aria-describedby="codigo-ayuda codigo-error"
            aria-invalid={!!error}
          />
          <small id="codigo-ayuda">Te lo entrega tu docente. No escribas tu nombre.</small>
          <p id="codigo-error" className="error" role="alert">
            {error}
          </p>
          <button className="boton" type="submit" disabled={ocupado}>
            Entrar a la agencia
          </button>
        </form>
      ) : (
        <form onSubmit={crearPerfil} className="formulario" noValidate>
          <p>
            Código <strong>{codigo}</strong>. Es tu primera vez: elige cómo te verán en la agencia.
          </p>

          <fieldset>
            <legend>Alias</legend>
            <div className="opciones-chip">
              {ALIAS.map((a) => (
                <label key={a} className="chip">
                  <input type="radio" name="alias" value={a} checked={alias === a} onChange={() => setAlias(a)} />
                  <span>{a.replace('Detective ', '')}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Avatar</legend>
            <div className="opciones-avatar">
              {AVATARES.map((a) => (
                <label key={a} className="chip chip--avatar">
                  <input type="radio" name="avatar" value={a} checked={avatar === a} onChange={() => setAvatar(a)} />
                  <span aria-hidden="true">{a}</span>
                  <span className="solo-lector">Avatar {a}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <p className="error" role="alert">
            {error}
          </p>
          <button className="boton" type="submit" disabled={ocupado}>
            {alias && avatar ? `Soy ${avatar} ${alias}` : 'Continuar'}
          </button>
          <button
            className="boton boton--secundario"
            type="button"
            onClick={() => {
              setNuevo(false);
              setError('');
            }}
          >
            Cambiar código
          </button>
        </form>
      )}

      {instalar && (
        <button className="boton boton--secundario instalar" onClick={() => void instalar()}>
          📲 Instalar en este celular (funciona sin internet)
        </button>
      )}

      <p className="pie">
        <Enlace a="docente" className="enlace-discreto">
          Acceso docente
        </Enlace>
      </p>
    </Pantalla>
  );
}
