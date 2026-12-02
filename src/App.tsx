import { useEffect, type ComponentType } from 'react';
import { navegar, RUTAS_PUBLICAS, useRuta, type Ruta } from './router/router';
import { ProveedorJuego, useJuego } from './state/GameContext';
import Ingreso from './screens/Ingreso';
import Diagnostico from './screens/Diagnostico';
import Cuartel from './screens/Cuartel';
import Caso from './screens/Caso';
import Veredicto from './screens/Veredicto';
import Jefe from './screens/Jefe';
import Expedientes from './screens/Expedientes';
import Insignias from './screens/Insignias';
import PanelDocente from './screens/PanelDocente';
import VistaBanco from './screens/VistaBanco';

const PANTALLAS: Record<Ruta, ComponentType> = {
  ingreso: Ingreso,
  diagnostico: Diagnostico,
  cuartel: Cuartel,
  caso: Caso,
  veredicto: Veredicto,
  jefe: Jefe,
  expedientes: Expedientes,
  insignias: Insignias,
  docente: PanelDocente,
  banco: VistaBanco,
};

function Enrutador() {
  const ruta = useRuta();
  const { estado } = useJuego();
  const e = estado.estudiante;

  // Sin sesión → Ingreso. Con sesión, en Ingreso → a donde corresponda.
  const destino: Ruta | null =
    !e && !RUTAS_PUBLICAS.includes(ruta)
      ? 'ingreso'
      : e && ruta === 'ingreso'
        ? e.diagnosticoCompleto
          ? 'cuartel'
          : 'diagnostico'
        : null;

  useEffect(() => {
    if (destino) navegar(destino);
  }, [destino]);

  const Actual = PANTALLAS[destino ?? ruta];
  return <Actual />;
}

export default function App() {
  return (
    <ProveedorJuego>
      <Enrutador />
    </ProveedorJuego>
  );
}
