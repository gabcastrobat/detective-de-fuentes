# 🔍 Detective de Fuentes

Juego educativo para fortalecer las competencias de **Ciencias Sociales de las Pruebas Saber 11** en estudiantes de grado 11.
El estudiante es un detective: en cada caso lee una **fuente** (gráfica, tabla, texto, testimonios, mapa o línea de tiempo)
y responde una pregunta tipo Saber 11. El juego se adapta a su nivel y registra lo que hace, porque el proyecto es una investigación.

Proyecto del semillero **ELITE**, Ingeniería de Sistemas, Universidad Mariana, para la I.E. Pedro León Torres (Yacuanquer, Nariño).

> La especificación completa está en [SPEC.md](SPEC.md). Las notas técnicas para quien programe están en [CLAUDE.md](CLAUDE.md).
> Para ver cómo se usa en una clase, con capturas reales, lee la **[situación simulada](docs/situacion-simulada.md)**.

## Qué hace

- **Funciona sin internet.** Es una PWA instalable: después de la primera carga, todo (app y banco de preguntas) queda en el celular.
- **Tres competencias**, una por "división" de la agencia: Pensamiento social (Archivo), Interpretación y análisis de perspectivas (Testigos) y Pensamiento reflexivo y sistémico (Conexiones).
- **Prueba de ingreso** de 9 casos que fija el nivel inicial (1 a 4) en cada división.
- **Motor adaptativo**: elige el siguiente caso según el nivel; sube con 3 aciertos seguidos y baja con 2 fallos seguidos.
- **Retroalimentación inmediata**: por qué la opción elegida era incorrecta, explicación y cómo leer la fuente.
- **Gamificación**: XP, rachas, rangos (Cadete → Detective Jefe), 6 insignias, pistas que cuestan XP, expedientes que se desbloquean e **interrogatorio final** (5 preguntas con 90 s cada una) cada 8 casos.
- **Registro de investigación**: cada acción queda guardada en el celular (IndexedDB) y se exporta en CSV listo para Excel.
- **Panel docente** con PIN: niveles y % de acierto por estudiante, misión semanal del curso, exportación CSV y vista previa del banco.
- **Sincronización opcional** con un servidor propio para juntar los datos de todos los celulares, sin duplicados.
- **Privacidad**: sin nombres, documentos ni correos; solo el código anónimo que entrega el docente y un alias elegido de una lista.

## Requisitos

- [Node.js](https://nodejs.org/) 24 (probado con 24.18).

## Uso rápido

```bash
npm install
npm run dev          # http://localhost:5173
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Todas las pruebas (Vitest) |
| `npm run typecheck` | Revisión de tipos |
| `npm run validar-banco` | Valida solo el banco de preguntas |
| `npm run build` | Compila la app a `dist/` (incluye el service worker) |
| `npm run preview` | Sirve `dist/` en http://localhost:4173 para probar el modo sin conexión |
| `npm run servidor:build` / `npm run servidor` | Compila y arranca el servidor de sincronización (ver [server/README.md](server/README.md)) |

**Probar el modo sin conexión:** `npm run build && npm run preview`, abrir la app una vez, detener el servidor y recargar la página.

## Agregar o editar preguntas

Las preguntas son archivos JSON en [`src/data/items/`](src/data/items/); los temas están en [`src/data/expedientes.json`](src/data/expedientes.json).
Agregar preguntas **no requiere tocar código**: basta con editar o crear un `.json` en esa carpeta.

- El formato está en [SPEC.md §7.1](SPEC.md) y lo revisa `src/data/schema.ts`: id `PS-D2-001`, 4 opciones, `porQueNo` en todas menos la correcta, 2 pistas que enseñan a leer la fuente (nunca dan la respuesta).
- `npm run validar-banco` muestra los errores. Los ítems con errores no entran al juego y aparecen en el panel docente.
- Las imágenes van en `public/img/fuentes/` en formato WebP (menos de 150 KB).
- Todo ítem nuevo entra con `"validadoPorDocente": false` hasta que lo revise un docente de sociales (Panel docente → "Ver todos los ítems").

## Estructura

```
src/
  engine/      motor adaptativo, puntaje, insignias e interrogatorio (funciones puras, con pruebas)
  data/        banco de preguntas, expedientes y validador
  state/       estado del juego (Context + useReducer)
  storage/     IndexedDB, registro de eventos, CSV, PIN y sincronización
  components/  renderizadores de fuentes, cronómetro, indicadores
  screens/     pantallas: Ingreso, Diagnóstico, Cuartel, Caso, Veredicto, Jefe, Expedientes, Insignias, Panel docente
server/        servidor de sincronización opcional (Node 24 + SQLite)
build/         plugin de Vite que genera el service worker
public/        manifest, íconos e imágenes de fuentes
```

## Datos de investigación

- **Panel docente** (enlace "Acceso docente" en la pantalla de ingreso): la primera vez pide crear un PIN de 4 a 8 números.
- `eventos.csv`: un evento por fila (respuestas, pistas, explicaciones, subidas y bajadas de nivel, insignias, interrogatorios, sesiones), con los campos de [SPEC.md §7.3](SPEC.md).
- `resumen_estudiantes.csv`: una fila por estudiante (niveles, XP, % de acierto por competencia, tiempos, sesiones).
- Los archivos están en UTF-8 con BOM y separados por `;` para que Excel en español los abra bien; se puede elegir `,` para R o Python.
- **Sin servidor, los datos son por dispositivo**: el docente exporta en cada celular. Con el servidor de sincronización se descargan consolidados.

## Publicar

- **GitHub Pages:** cada push a `main` corre las pruebas, compila y publica en https://gabcastrobat.github.io/detective-de-fuentes/ ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)). Si las pruebas fallan, no se publica.
- La app es estática: el contenido de `dist/` se puede publicar en cualquier hosting estático, incluso en una subcarpeta.
- **Necesita HTTPS** para funcionar sin conexión y poder instalarse.
- El servidor de sincronización es opcional; ver [server/README.md](server/README.md), incluida la nota sobre la Ley 1581 de 2012.

## Estado

Las 6 fases del SPEC están implementadas, con 183 pruebas automáticas. Antes de usarlo con estudiantes falta:

- [ ] Que un docente de sociales revise los 9 ítems de ejemplo y que el equipo amplíe el banco (con solo 9 ítems las preguntas se repiten pronto).
- [ ] Probar la instalación en un celular Android real y su uso en modo avión.
- [ ] Definir el manejo de datos con la institución (autorización de las familias, quién administra el servidor, tiempo de conservación).

## Licencia

Código bajo licencia [MIT](LICENSE): se puede usar, copiar, modificar y distribuir, conservando el aviso de copyright.
