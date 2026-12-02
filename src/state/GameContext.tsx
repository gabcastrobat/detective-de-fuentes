import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { banco } from '../data/banco';
import type { Estudiante, IdOpcion, Item } from '../data/schema';
import { itemsDiagnostico, nextItem } from '../engine/adaptive';
import { itemsJefe } from '../engine/jefe';
import { navegar } from '../router/router';
import {
  borrarConfig,
  cargarEstudiante,
  escribirConfig,
  guardarEstudiante,
  leerConfig,
  migrarDesdeLocalStorage,
  pedirAlmacenamientoPersistente,
} from '../storage/db';
import { cerrarSesionPendiente, guardarOps } from '../storage/logger';
import { avisarCambios } from '../storage/sync';
import { crearEstudiante, crearReducer, estadoJuegoInicial, estadoMotor, type Diagnostico, type EstadoJuego } from './juego';

const reducer = crearReducer(banco);
const itemPorId = new Map(banco.map((i) => [i.id, i]));
const CLAVE_ACTUAL = 'actual';
const claveDiagnostico = (codigo: string) => `diagnostico:${codigo}`;

const nuevoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Entra con un estudiante (nueva sesión) y, si dejó la prueba de ingreso a medias, la retoma. */
function conEstudiante(estudiante: Estudiante, diagnostico: Diagnostico | null | undefined): EstadoJuego {
  const ts = Date.now();
  const s = reducer(estadoJuegoInicial, { tipo: 'INGRESAR', estudiante, sesionId: nuevoId(), ts });
  return diagnostico ? reducer(s, { tipo: 'RESTAURAR_DIAGNOSTICO', diagnostico, ts }) : s;
}

interface ValorJuego {
  estado: EstadoJuego;
  item: (id: string) => Item | undefined;
  ingresar: (codigo: string, perfil?: { alias: string; avatar: string }) => Promise<void>;
  salir: () => void;
  iniciarDiagnostico: () => void;
  nuevoCaso: (foco?: string | null) => void;
  siguiente: () => void;
  usarPista: () => void;
  responder: (opcion: IdOpcion) => void;
  verExplicacion: () => void;
  iniciarJefe: () => void;
  responderJefe: (indice: number, respuesta: IdOpcion | null) => void;
  enfocarExpediente: (expedienteId: string | null) => void;
}

const Contexto = createContext<ValorJuego | null>(null);

export function ProveedorJuego({ children }: { children: ReactNode }) {
  const [estado, dispatch] = useReducer(reducer, estadoJuegoInicial);
  const [listo, setListo] = useState(false);
  const [errorAlmacen, setErrorAlmacen] = useState(false);

  // ── Al abrir: migrar datos viejos, cerrar la sesión anterior y retomar al estudiante.
  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        await migrarDesdeLocalStorage();
        await cerrarSesionPendiente();
        void pedirAlmacenamientoPersistente();
        const codigo = await leerConfig<string>(CLAVE_ACTUAL);
        const e = codigo ? await cargarEstudiante(codigo) : null;
        const diag = e ? await leerConfig<Diagnostico>(claveDiagnostico(e.codigo)) : null;
        if (e && vigente) dispatch({ tipo: 'CARGAR', estado: conEstudiante(e, diag) });
      } catch (err) {
        console.error('[almacenamiento] No se pudo abrir IndexedDB', err);
        if (vigente) setErrorAlmacen(true);
      } finally {
        if (vigente) setListo(true);
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  // ── Guardado continuo (solo después de cargar, para no pisar datos con el estado vacío).
  useEffect(() => {
    if (listo && estado.estudiante) guardarEstudiante(estado.estudiante).catch((err) => console.error('[guardar estudiante]', err));
  }, [listo, estado.estudiante]);

  const codigo = estado.estudiante?.codigo ?? null;
  useEffect(() => {
    if (!listo) return;
    (codigo ? escribirConfig(CLAVE_ACTUAL, codigo) : borrarConfig(CLAVE_ACTUAL)).catch((err) => console.error('[config actual]', err));
  }, [listo, codigo]);

  useEffect(() => {
    if (!listo || !codigo) return;
    const d = estado.diagnostico;
    (d && !d.terminado ? escribirConfig(claveDiagnostico(codigo), d) : borrarConfig(claveDiagnostico(codigo))).catch((err) =>
      console.error('[guardar diagnóstico]', err),
    );
  }, [listo, codigo, estado.diagnostico]);

  // ── Registro de eventos: lo pendiente se escribe enseguida; si falla, se reintenta.
  const [reintento, setReintento] = useState(0);
  useEffect(() => {
    if (!estado.pendientes.length) return;
    const lote = estado.pendientes;
    guardarOps(lote)
      .then(() => {
        dispatch({ tipo: 'EVENTOS_GUARDADOS', claves: lote.map((o) => o.clave) });
        avisarCambios(); // si hay servidor configurado, se envía en unos segundos
      })
      .catch((err) => {
        console.error('[registro] No se pudieron guardar eventos; se reintentará', err);
        setTimeout(() => setReintento((n) => n + 1), 2000);
      });
  }, [estado.pendientes, reintento]);

  // ── Acciones
  const ingresar = useCallback(async (codigo: string, perfil?: { alias: string; avatar: string }) => {
    const existente = await cargarEstudiante(codigo);
    const estudiante = existente ?? (perfil ? crearEstudiante(codigo, perfil.alias, perfil.avatar, Date.now()) : null);
    if (!estudiante) return;
    const diag = await leerConfig<Diagnostico>(claveDiagnostico(codigo));
    dispatch({ tipo: 'CARGAR', estado: conEstudiante(estudiante, diag) });
    navegar(estudiante.diagnosticoCompleto ? 'cuartel' : 'diagnostico');
  }, []);

  const salir = useCallback(() => {
    dispatch({ tipo: 'SALIR', ts: Date.now() });
    navegar('ingreso');
  }, []);

  const iniciarDiagnostico = useCallback(() => {
    dispatch({ tipo: 'INICIAR_DIAGNOSTICO', itemIds: itemsDiagnostico(banco).map((i) => i.id), ts: Date.now() });
    navegar('caso');
  }, []);

  /** `foco`: expediente para este caso (al elegirlo en Expedientes); por defecto, el que esté en foco. */
  const nuevoCaso = useCallback((foco?: string | null) => {
    const e = estado.estudiante;
    if (!e) return;
    const f = foco === undefined ? estado.expedienteFoco : foco;
    // Con expediente en foco; si ese expediente no tiene casos, cualquiera desbloqueado.
    const sel = nextItem(estadoMotor(e, estado.sesionRespondidos, f), banco) ?? nextItem(estadoMotor(e, estado.sesionRespondidos), banco);
    if (!sel) return;
    dispatch({ tipo: 'MOSTRAR_CASO', itemId: sel.item.id, modo: 'normal', motivo: sel.motivo, ts: Date.now() });
    navegar('caso');
  }, [estado.estudiante, estado.sesionRespondidos, estado.expedienteFoco]);

  const iniciarJefe = useCallback(() => {
    const e = estado.estudiante;
    if (!e) return;
    const items = itemsJefe(estadoMotor(e, estado.sesionRespondidos), banco);
    dispatch({ tipo: 'INICIAR_JEFE', itemIds: items.map((i) => i.id), ts: Date.now() });
    navegar('jefe');
  }, [estado.estudiante, estado.sesionRespondidos]);

  /** Botón "Siguiente" del veredicto: sigue el diagnóstico o pide un caso nuevo. */
  const siguiente = useCallback(() => {
    const d = estado.diagnostico;
    if (d && !d.terminado) {
      if (d.indice < d.itemIds.length) {
        dispatch({ tipo: 'MOSTRAR_CASO', itemId: d.itemIds[d.indice], modo: 'diagnostico', motivo: 'diagnostico', ts: Date.now() });
        navegar('caso');
      } else {
        dispatch({ tipo: 'FINALIZAR_DIAGNOSTICO', ts: Date.now() });
        navegar('diagnostico');
      }
      return;
    }
    nuevoCaso();
  }, [estado.diagnostico, nuevoCaso]);

  const valor = useMemo<ValorJuego>(
    () => ({
      estado,
      item: (id) => itemPorId.get(id),
      ingresar,
      salir,
      iniciarDiagnostico,
      nuevoCaso,
      siguiente,
      usarPista: () => dispatch({ tipo: 'USAR_PISTA', ts: Date.now() }),
      responder: (respuesta) => {
        dispatch({ tipo: 'RESPONDER', respuesta, ts: Date.now() });
        navegar('veredicto');
      },
      verExplicacion: () => dispatch({ tipo: 'VER_EXPLICACION', ts: Date.now() }),
      iniciarJefe,
      responderJefe: (indice, respuesta) => dispatch({ tipo: 'RESPONDER_JEFE', indice, respuesta, ts: Date.now() }),
      enfocarExpediente: (expedienteId) => dispatch({ tipo: 'ENFOCAR_EXPEDIENTE', expedienteId }),
    }),
    [estado, ingresar, salir, iniciarDiagnostico, nuevoCaso, siguiente, iniciarJefe],
  );

  if (!listo) {
    return (
      <main className="pantalla cargando" aria-busy="true">
        <p>Abriendo la agencia…</p>
      </main>
    );
  }

  return (
    <Contexto.Provider value={valor}>
      {errorAlmacen && (
        <p className="aviso-error" role="alert">
          Este navegador no permite guardar el progreso (¿modo incógnito?). Puedes jugar, pero no se guardará nada.
        </p>
      )}
      {children}
    </Contexto.Provider>
  );
}

export function useJuego(): ValorJuego {
  const v = useContext(Contexto);
  if (!v) throw new Error('useJuego debe usarse dentro de <ProveedorJuego>');
  return v;
}
