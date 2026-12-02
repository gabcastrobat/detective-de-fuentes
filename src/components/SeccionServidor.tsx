import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { contarPendientes } from '../storage/db';
import { fechaHoraLocal } from '../storage/resumen';
import type { Separador } from '../storage/exportCsv';
import {
  descargarDelServidor,
  guardarConfigSync,
  leerConfigSync,
  leerEstadoSync,
  probarServidor,
  sincronizar,
  type ConfigSync,
  type EstadoSync,
} from '../storage/sync';

/** Panel docente: conexión con el servidor de sincronización (fase 6, opcional). */
export function SeccionServidor({ grupo, separador, alSincronizar }: { grupo: string; separador: Separador; alSincronizar: () => void }) {
  const [config, setConfig] = useState<ConfigSync | null>(null);
  const [url, setUrl] = useState('');
  const [clave, setClave] = useState('');
  const [estado, setEstado] = useState<EstadoSync | null>(null);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const refrescar = useCallback(async () => {
    const [c, e, p] = await Promise.all([leerConfigSync(), leerEstadoSync(), contarPendientes()]);
    setConfig(c);
    setEstado(e);
    setPendientes(p);
    if (c) {
      setUrl(c.url);
      setClave(c.clave);
    }
  }, []);
  useEffect(() => {
    void refrescar();
  }, [refrescar]);

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    setMensaje(null);
    if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url.trim())) {
      return setMensaje({ tipo: 'error', texto: 'La dirección debe empezar por https:// (o http://localhost para pruebas).' });
    }
    setOcupado(true);
    const prueba = await probarServidor({ url, clave });
    if (prueba.ok) {
      await guardarConfigSync({ url, clave });
      setMensaje({ tipo: 'ok', texto: `Conectado. El servidor tiene ${prueba.eventos} eventos de ${prueba.estudiantes} estudiantes.` });
      await enviar();
    } else {
      setMensaje({ tipo: 'error', texto: prueba.error });
    }
    setOcupado(false);
    await refrescar();
  };

  const enviar = async () => {
    setOcupado(true);
    const r = await sincronizar();
    if (r.estado === 'ok') setMensaje({ tipo: 'ok', texto: r.enviados ? `Se enviaron ${r.enviados} eventos.` : 'Todo está al día.' });
    else if (r.estado === 'error') setMensaje({ tipo: 'error', texto: `${r.error}. Los datos siguen guardados aquí y se enviarán después.` });
    setOcupado(false);
    await refrescar();
    alSincronizar();
  };

  const descargar = async (archivo: 'eventos.csv' | 'resumen_estudiantes.csv') => {
    if (!config) return;
    try {
      await descargarDelServidor(config, archivo, { sep: separador, ...(grupo ? { grupo } : {}) });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo descargar' });
    }
  };

  const desconectar = async () => {
    await guardarConfigSync(null);
    setUrl('');
    setClave('');
    setMensaje(null);
    await refrescar();
  };

  return (
    <section className="tarjeta" aria-labelledby="titulo-servidor">
      <h2 id="titulo-servidor">Servidor de sincronización (opcional)</h2>
      <p className="nota">
        Si el colegio tiene un servidor, cada celular le envía sus registros cuando hay internet. Así puedes descargar en un solo
        archivo los datos de todos los dispositivos. Sin servidor, todo sigue funcionando en cada celular.
      </p>

      {config && pendientes !== null && (
        <ul className="estado-sync">
          <li>
            <strong>{pendientes}</strong> {pendientes === 1 ? 'evento pendiente' : 'eventos pendientes'} de enviar desde este dispositivo
          </li>
          {estado?.ultimoExitoTs && <li>Último envío exitoso: {fechaHoraLocal(estado.ultimoExitoTs).slice(0, 16)}</li>}
          {estado?.ultimoError && <li className="error">Último problema: {estado.ultimoError}</li>}
        </ul>
      )}

      <form className="formulario" onSubmit={guardar} noValidate>
        <label htmlFor="sync-url">Dirección del servidor</label>
        <input
          id="sync-url"
          className="campo"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://detective.mi-colegio.edu.co"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <label htmlFor="sync-clave">Clave del colegio</label>
        <input id="sync-clave" className="campo" type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} />
        <button className="boton" type="submit" disabled={ocupado || !url || !clave}>
          {config ? 'Guardar y probar' : 'Conectar'}
        </button>
      </form>

      {mensaje && (
        <p className={mensaje.tipo === 'ok' ? 'ok' : 'error'} role="status">
          {mensaje.texto}
        </p>
      )}

      {config && (
        <div className="pila pila--compacta">
          <button className="boton boton--secundario" onClick={() => void enviar()} disabled={ocupado}>
            ↻ Sincronizar ahora
          </button>
          <button className="boton boton--secundario" onClick={() => void descargar('eventos.csv')}>
            ⬇ eventos.csv de todos los dispositivos {grupo && `(grupo ${grupo})`}
          </button>
          <button className="boton boton--secundario" onClick={() => void descargar('resumen_estudiantes.csv')}>
            ⬇ resumen_estudiantes.csv de todos los dispositivos {grupo && `(grupo ${grupo})`}
          </button>
          <button className="boton boton--terciario" onClick={() => void desconectar()}>
            Desconectar este dispositivo del servidor
          </button>
        </div>
      )}
    </section>
  );
}
