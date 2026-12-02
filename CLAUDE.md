# Detective de Fuentes — guía rápida

Juego PWA offline para practicar Ciencias Sociales tipo Saber 11 (grado 11, colegio rural en Yacuanquer, Nariño). La especificación completa está en `SPEC.md`: **léela antes de cambiar algo grande**.

## Forma de trabajo
- Trabajar **por fases** (SPEC §11). Al terminar una fase: detenerse, resumir y esperar confirmación.
- Estado actual: **las 6 fases del SPEC están terminadas** (incluida la opcional de sincronización).

## Sincronización (fase 6)
- Servidor en `server/` (Node 24, `node:sqlite`, sin dependencias): ver `server/README.md`. Se compila con `npm run servidor:build` (Vite, reutiliza `src/storage/exportCsv.ts` y `resumen.ts`).
- IndexedDB v2: cada evento guarda `_rev` y `_pendiente` (índice `porPendiente`). Toda escritura con cambios sube `_rev` y deja pendiente; `marcarSincronizados` solo marca si la `_rev` no cambió. `sinControl()` quita esos campos al exportar/enviar.
- `src/storage/sync.ts`: lotes de 200; mutex; reintento automático (al abrir, `online`, 5 s tras actividad, cada 2 min). Los rechazados por el servidor no se reenvían.
- Configuración por dispositivo en el panel docente (URL + clave), guardada en `config.sync`.
- Pruebas de punta a punta en `src/storage/__tests__/sync.test.ts` (fake-indexeddb + servidor real en memoria).
- Las pruebas (`__tests__`) se revisan con `tsconfig.node.json` (corren en Node).

## Gamificación completa (fase 5)
- Jefe (`engine/jefe.ts`, `screens/Jefe.tsx`): se habilita con `casosDesdeJefe >= 8` (solo casos normales). 5 preguntas elegidas con `nextItem`, 90 s c/u, sin pistas, resultado al final. Suma XP/historial/insignias pero **no mueve niveles**. 4/5 → desbloquea el siguiente expediente por `orden` y reinicia el contador; si falla, puede reintentar enseguida. `RESPONDER_JEFE` lleva `indice` para que cronómetro y toque no cuenten doble.
- Expedientes: el estudiante puede enfocar uno (`expedienteFoco`); si no tiene casos, el motor usa todos los desbloqueados.
- Estudiantes guardados antes de una versión nueva: completar campos en `completarEstudiante` (juego.ts).

## PWA (offline)
- `build/serviceWorker.ts`: plugin de Vite que genera `dist/sw.js` con la lista de TODO el build + `public/`. Versión = hash del contenido y del propio SW. Navegación → `index.html` de la caché; `ignoreVary: true` (algunos servidores mandan `Vary: Origin`).
- El SW solo se registra en producción (`src/pwa.ts`). Para probar offline: `npm run build && npm run preview`, abrir, detener el servidor y recargar.
- `base: './'`: se puede publicar en cualquier carpeta. **Requiere HTTPS** (o localhost) para el service worker y la instalación.
- Íconos en `public/icons/` (192, 512, maskable 512, apple-touch). Botón "Instalar" en Ingreso cuando el navegador ofrece `beforeinstallprompt`.
- tsconfig dividido: `tsconfig.app.json` (src) y `tsconfig.node.json` (vite.config + build/).

## Registros (`src/storage/`)
- `db.ts`: IndexedDB con `idb` (almacenes `estudiantes`, `eventos`, `config`). Migra al abrir lo que había en localStorage (fase 3).
- El reducer no escribe en la base: deja `OpRegistro` en `estado.pendientes` y GameContext las guarda con `guardarOps` (logger.ts). Escribir con `put` por `id` hace que reintentos/StrictMode no dupliquen.
- Una sola `respuesta` por respuesta: se escribe al responder y, si abre la explicación, se **actualiza** (`abrioExplicacion`, `xpGanado`) y se agrega `ver_explicacion`.
- `fin_sesion`: con "Cerrar sesión", o al abrir de nuevo la app con la hora del último evento (`detalle=sin_cierre_explicito`).
- Ids de evento `${sesionId}-${n}`: únicos entre dispositivos (para el sync de la fase 6).
- `exportCsv.ts`: UTF-8 con BOM, `;` por defecto (Excel es-CO), 1/0, fechas en hora de Colombia. Verificado abriendo los archivos en Excel 16.
- Panel docente y `#/banco` piden PIN (`pin.ts`, solo se guarda el hash SHA-256). Si se olvida el PIN hay que borrar los datos del sitio.
- Los datos son **por dispositivo** hasta la fase 6: el docente exporta en cada celular.

## Estado del juego (`src/state/`)
- `juego.ts`: reducer puro (`crearReducer`); la hora llega en cada acción. `RESPONDER` calcula XP, nivel, racha, estadísticas e insignias y deja todo en `veredicto` (base para el evento `respuesta` de la fase 4).
- `GameContext.tsx`: proveedor + acciones (`nuevoCaso`, `responder`, `siguiente`…). El azar (`nextItem`) se usa en los manejadores, nunca en el reducer.
- `persistencia.ts`: **provisional con localStorage**; en la fase 4 pasa a IndexedDB. Guarda un mapa código → estudiante (celulares compartidos) y la prueba de ingreso en curso, para retomarla si se cierra la pestaña.
- Diagnóstico: sin pistas, con veredicto después de cada caso; no mueve rachas de nivel. Casos normales: solo de expedientes desbloqueados.
- Alias y avatar se eligen de una lista cerrada (nadie escribe su nombre).
- `#/banco` (desde el Panel docente): todos los ítems renderizados con la respuesta marcada, más muestras de gráfica de barras e imagen.
- No exportes funciones sueltas desde archivos `.tsx` de componentes (rompe el hot reload): ponlas en un `.ts` aparte.

## Motor (`src/engine/`)
- `adaptive.ts`: `nextItem(estado, banco, {ahora, rng})`, `updateLevel(estado, resultado)`, diagnóstico (`itemsDiagnostico`, `estadoDesdeDiagnostico`). El azar y la hora se inyectan.
- `scoring.ts`: `calcularPuntaje` (cada pista usada divide el XP a la mitad; bono de racha +5 al llegar a 3 y +15 en 5, 10, 15…), `rangoPara`, `progresoRango`.
- `badges.ts`: `actualizarEstadisticas` + `nuevasInsignias`; los días se cuentan en hora de Colombia (UTC−5).
- Reglas de nivel: solo los aciertos en el nivel o por encima suman para subir; cualquier fallo suma para bajar; al completar una racha, los contadores vuelven a 0.

## Comandos
- `npm run dev`: servidor de desarrollo (puerto 5173)
- `npm test`: pruebas con Vitest (`src/**/__tests__/*.test.ts`)
- `npm run typecheck`: revisión de tipos; `npm run build`: compila a `dist/`

## Convenciones
- React + Vite + TypeScript estricto. Estado con Context + `useReducer` (sin Redux).
- **Sin dependencias pesadas.** Gráficas en SVG propio. El build inicial debe pesar < 1 MB.
- Enrutador hash propio en `src/router/router.tsx` (`#/cuartel`); para agregar una pantalla, súmala a `RUTAS` y a `PANTALLAS` en `App.tsx`.
- Estilos: variables de tema en `src/styles/tema.css` (oscuro + ámbar, contraste AA). Botones de al menos 48 px de alto; diseño para 360 px de ancho.
- Todo el texto de la interfaz en **español de Colombia**. El código usa nombres en español.
- El motor (`src/engine/`) son **funciones puras** con pruebas: nada de React ni IndexedDB allí.

## Banco de preguntas
- Ítems en `src/data/items/*.json` (cualquier archivo nuevo se carga solo). Expedientes en `src/data/expedientes.json`.
- `src/data/schema.ts` define los tipos y `validarItem`/`validarBanco`. Los ítems inválidos se descartan al cargar y se listan en el Panel docente (`#/docente`).
- Reglas clave: id `COMP-D<n>-NNN` coherente con competencia y dificultad, 4 opciones A–D, `porQueNo` en `null` **solo** en la correcta, exactamente 2 pistas, texto de fuente ≤ 120 palabras, imágenes WebP.
- Las pistas enseñan a **leer la fuente**; nunca dan la respuesta.
- Todo ítem nuevo entra con `validadoPorDocente: false` hasta que lo revise un docente.

## Privacidad (Ley 1581 de 2012)
Nunca guardar nombre real, documento ni correo. Solo el código anónimo que asigna el docente.
