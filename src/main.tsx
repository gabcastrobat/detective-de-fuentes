import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { iniciarPwa } from './pwa';
import { iniciarSincronizacionAutomatica } from './storage/sync';
import './styles/tema.css';

iniciarPwa();
iniciarSincronizacionAutomatica(); // no hace nada hasta que el docente configure un servidor

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
