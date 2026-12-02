# SPEC — "Detective de Fuentes"

Juego educativo gamificado para fortalecer competencias de **Ciencias Sociales (Pruebas Saber 11)** en estudiantes de grado 11 de la I.E. Pedro León Torres (Yacuanquer, Nariño).
Proyecto de semillero ELITE — Ingeniería de Sistemas, Universidad Mariana.

> **Instrucción para Claude Code:** lee este documento completo antes de escribir código. Trabaja por fases (sección 11), una a la vez. Al terminar cada fase, detente, resume lo hecho y espera confirmación antes de seguir.

---

## 1. Contexto (por qué existe esto)

- Colegio rural, conectividad irregular, estudiantes con celulares Android de gama baja.
- Problema: enseñanza basada en memorización; las Pruebas Saber 11 evalúan **interpretar y analizar**, no recordar datos.
- El juego debe:
  1. Diagnosticar el nivel de cada estudiante por competencia.
  2. Adaptar la dificultad (Zona de Desarrollo Próximo de Vygotsky).
  3. Motivar con mecánicas de juego (niveles, puntajes, retroalimentación inmediata, progresión).
  4. **Registrar todo** lo que hace el estudiante, porque el proyecto es una investigación y esos registros son datos.

## 2. Concepto del juego

El estudiante es un **detective** de una agencia. Cada **caso** le presenta una **fuente** (gráfica, tabla, mapa, fragmento de prensa, caricatura, testimonio) y una **pregunta tipo Saber 11** (4 opciones, una correcta). Resolver casos da **XP**, sube de **rango** y desbloquea **expedientes** (temas) nuevos.

Las tres competencias evaluadas (una por "división" de la agencia):

| ID | Competencia | División en el juego | Qué se le pide |
|---|---|---|---|
| `PS` | Pensamiento social | División Archivo | Usar conceptos de ciencias sociales (Constitución, Estado, economía, territorio) para entender un caso |
| `IAP` | Interpretación y análisis de perspectivas | División Testigos | Identificar quién dice qué, qué interés defiende y qué supuestos tiene |
| `PRS` | Pensamiento reflexivo y sistémico | División Conexiones | Relacionar causas, consecuencias y dimensiones (económica, ambiental, política, cultural) |

## 3. Ciclo de juego (core loop)

```
Inicio → Elegir expediente → Caso (fuente + pregunta) → Responder
   → Retroalimentación inmediata (correcto/incorrecto + explicación + pista de "cómo leer la fuente")
   → +XP / racha → Motor adaptativo elige siguiente caso
   → Cada 8 casos: "Interrogatorio final" (jefe de nivel)
   → Subir de rango / desbloquear expediente
```

Sesión típica: 10–15 minutos (cabe en una clase o en el bus).

## 4. Gamificación

| Mecánica | Regla |
|---|---|
| **XP** | Correcta = 10 XP × multiplicador de dificultad (D1 = 1, D2 = 1.5, D3 = 2, D4 = 3). Incorrecta = 2 XP si el estudiante abre la explicación (premia aprender del error). |
| **Racha** | 3 correctas seguidas = bono +5 XP; 5 seguidas = +15 XP. Se reinicia al fallar. |
| **Rangos** | Cadete (0) → Agente (200) → Inspector (600) → Detective (1200) → Detective Jefe (2000). |
| **Insignias** | "Ojo de halcón" (10 gráficas correctas), "Escucha a todos" (10 de IAP), "Todo está conectado" (10 de PRS), "Constitucional" (10 de PS), "Sin rendirse" (abrir 20 explicaciones), "Constante" (jugar 5 días distintos). |
| **Pistas** | 2 pistas por caso. Usar una reduce el XP a la mitad. La pista enseña a **leer la fuente**, nunca da la respuesta. |
| **Interrogatorio final (jefe)** | 5 preguntas, cronómetro de 90 s por pregunta (como presión de simulacro). Pasar con 4/5 desbloquea el siguiente expediente. Si falla, ve las explicaciones y puede reintentar. |
| **Misión del curso** | Contador colectivo semanal visible para el grupo (ej.: "El grado 11 resuelve 300 casos esta semana"). En el MVP basta con que el docente lo vea en su panel. |

**Retroalimentación inmediata es obligatoria:** toda respuesta muestra en < 1 s si fue correcta y por qué, incluyendo por qué la opción elegida era incorrecta.

## 5. Motor adaptativo

Cada estudiante tiene un **nivel por competencia** del 1 al 4 (se alinea con los 4 niveles de desempeño del ICFES).

### 5.1 Diagnóstico inicial
- 9 casos: 3 por competencia, en dificultades D1, D2, D3.
- Nivel inicial por competencia = mayor dificultad acertada (mínimo 1). Ninguna acertada → nivel 1.
- Se presenta como "Prueba de ingreso a la agencia", no como examen.

### 5.2 Selección del siguiente caso
1. Elegir la competencia con **menor nivel** (empate → la menos jugada en la sesión). Con probabilidad 30 % elegir otra al azar para variar.
2. Dificultad objetivo = nivel actual de esa competencia.
3. Elegir un ítem de esa competencia y dificultad que el estudiante **no haya respondido**; si se acabaron, uno que haya fallado hace más de 3 días; si tampoco hay, bajar una dificultad.

### 5.3 Ajuste de nivel
- 3 aciertos seguidos en su dificultad actual → sube 1 nivel (máx. 4).
- 2 fallos seguidos → baja 1 nivel (mín. 1).
- Implementarlo como **función pura** `nextItem(state, bank)` y `updateLevel(state, result)` en `src/engine/`, con pruebas unitarias.

## 6. Tipos de fuente

| Tipo | Cómo se renderiza |
|---|---|
| `grafica` | SVG generado desde datos JSON (barras o líneas). **Sin librerías de gráficas pesadas.** |
| `tabla` | Tabla HTML desde JSON |
| `texto` | Fragmento de prensa, ley o discurso (máx. ~120 palabras) |
| `testimonios` | 2–4 tarjetas con actor + cita (para IAP) |
| `imagen` | Mapa o caricatura (imagen local optimizada, WebP, < 150 KB) |
| `linea_tiempo` | Lista de eventos con fecha, para relacionar procesos (no para memorizar fechas) |

## 7. Modelo de datos

### 7.1 Ítem (banco de preguntas, `src/data/items/*.json`)
```json
{
  "id": "PS-D2-001",
  "competencia": "PS",
  "dificultad": 2,
  "expediente": "constitucion-1991",
  "estandarMEN": "Texto del estándar básico de competencia al que apunta (lo completa el equipo)",
  "fuente": {
    "tipo": "texto",
    "titulo": "Caso de la vereda El Rosal",
    "contenido": "...",
    "datos": null,
    "imagen": null,
    "referencia": "Elaboración propia con fines educativos"
  },
  "enunciado": "...",
  "opciones": [
    { "id": "A", "texto": "...", "porQueNo": "..." },
    { "id": "B", "texto": "...", "porQueNo": null },
    { "id": "C", "texto": "...", "porQueNo": "..." },
    { "id": "D", "texto": "...", "porQueNo": "..." }
  ],
  "correcta": "B",
  "explicacion": "Por qué B es correcta",
  "pistas": ["Pista 1: fíjate en...", "Pista 2: ..."],
  "validadoPorDocente": false
}
```
`porQueNo` es `null` solo para la opción correcta.

### 7.2 Estudiante (local)
```json
{
  "codigo": "IEPLT-11A-07",
  "alias": "Detective Cóndor",
  "grupo": "11A",
  "niveles": { "PS": 2, "IAP": 1, "PRS": 2 },
  "xp": 340,
  "rango": "Agente",
  "racha": 2,
  "insignias": ["ojo-de-halcon"],
  "expedientesDesbloqueados": ["constitucion-1991", "territorio"],
  "historial": { "PS-D2-001": [{ "ts": 1764700000000, "correcta": true }] },
  "diagnosticoCompleto": true
}
```

### 7.3 Evento de registro (log de investigación)
```json
{
  "ts": 1764700000000,
  "codigo": "IEPLT-11A-07",
  "sesionId": "uuid",
  "evento": "respuesta",
  "itemId": "PS-D2-001",
  "competencia": "PS",
  "dificultad": 2,
  "respuesta": "B",
  "correcta": true,
  "tiempoMs": 41200,
  "pistasUsadas": 0,
  "abrioExplicacion": false,
  "nivelAntes": 2,
  "nivelDespues": 2,
  "xpGanado": 15
}
```
Eventos a registrar: `inicio_sesion`, `fin_sesion`, `diagnostico_inicio`, `diagnostico_fin`, `respuesta`, `pista`, `ver_explicacion`, `subida_nivel`, `bajada_nivel`, `insignia`, `jefe_inicio`, `jefe_fin`, `desbloqueo_expediente`.

## 8. Pantallas

1. **Ingreso**: código de estudiante (lo entrega el docente) + elegir alias y avatar. Sin correo, sin contraseña, sin nombre real.
2. **Prueba de ingreso** (diagnóstico, solo la primera vez).
3. **Cuartel**: rango, barra de XP, racha, 3 barras de nivel (una por división), botón "Nuevo caso", acceso a expedientes e insignias.
4. **Caso**: fuente arriba, pregunta y 4 opciones abajo, botones de pista. Pensada para pantalla de celular (vertical, 360 px de ancho mínimo).
5. **Veredicto**: correcto/incorrecto, explicación, `porQueNo` de la opción elegida, XP ganado, botón "Siguiente caso".
6. **Interrogatorio final** (jefe): igual que Caso pero con cronómetro y resultado al final.
7. **Expedientes**: lista de temas, bloqueados/desbloqueados.
8. **Insignias**.
9. **Panel docente** (ruta protegida con PIN simple): tabla por estudiante (niveles, XP, casos resueltos, % acierto por competencia), progreso de la misión del curso y botón **Exportar CSV**.

## 9. Registros y datos para la investigación

- Todos los eventos (7.3) se guardan en **IndexedDB** al instante; nunca se pierden aunque no haya internet.
- Exportación CSV desde el panel docente: `eventos.csv` (un evento por fila) y `resumen_estudiantes.csv` (una fila por estudiante).
- **Privacidad (Ley 1581 de 2012 — los estudiantes pueden ser menores de edad):** no se guarda nombre real, documento ni correo. Solo el código anónimo que asigna el docente. La tabla código ↔ nombre la guarda el docente fuera de la app.
- Fase opcional: sincronizar con un backend cuando haya conexión (ver Fase 6).

## 10. Stack y restricciones técnicas

- **React + Vite + TypeScript**, como **PWA instalable** que funciona 100 % offline (service worker con caché de toda la app y del banco de preguntas).
- Estado: React Context + `useReducer` (sin Redux).
- Persistencia: IndexedDB (librería `idb` o equivalente ligera).
- Estilos: CSS modules o Tailwind; tema visual "agencia de detectives" con paleta oscura y acentos ámbar; buen contraste (WCAG AA).
- Pruebas: Vitest para `src/engine/`.
- Peso objetivo: build inicial < 1 MB sin contar imágenes. Debe correr fluido en un Android de gama baja.
- Todo el texto de la interfaz en español de Colombia.

### Estructura de carpetas
```
detective-de-fuentes/
├── public/
│   ├── manifest.webmanifest
│   └── img/fuentes/            # mapas y caricaturas (WebP)
├── src/
│   ├── engine/
│   │   ├── adaptive.ts         # nextItem, updateLevel
│   │   ├── scoring.ts          # XP, rachas, rangos
│   │   ├── badges.ts           # reglas de insignias
│   │   └── __tests__/
│   ├── data/
│   │   ├── items/              # ps.json, iap.json, prs.json
│   │   ├── expedientes.json
│   │   └── schema.ts           # tipos + validación del banco al cargar
│   ├── storage/
│   │   ├── db.ts               # IndexedDB
│   │   ├── logger.ts           # logEvent()
│   │   └── exportCsv.ts
│   ├── components/
│   │   └── sources/            # GraficaSVG, Tabla, Texto, Testimonios, Imagen, LineaTiempo
│   ├── screens/                # Ingreso, Diagnostico, Cuartel, Caso, Veredicto, Jefe, Expedientes, Insignias, PanelDocente
│   ├── state/                  # GameContext, reducer
│   └── App.tsx
├── CLAUDE.md                   # resumen corto de este SPEC + convenciones
└── SPEC.md                     # este archivo
```

## 11. Fases de desarrollo

| Fase | Entregable | Listo cuando... |
|---|---|---|
| **1. Base** | Proyecto Vite + TS, rutas, tipos de `schema.ts`, validador del banco, 9 ítems de ejemplo (3 por competencia) | `npm run dev` abre la app y el validador rechaza un ítem mal formado |
| **2. Motor** | `adaptive.ts`, `scoring.ts`, `badges.ts` con pruebas | Todas las pruebas pasan, incluyendo subir/bajar nivel y fallback cuando se acaban ítems |
| **3. Juego jugable** | Ingreso, Diagnóstico, Cuartel, Caso, Veredicto + los 6 renderizadores de fuente | Se puede jugar de principio a fin en el celular |
| **4. Registros** | IndexedDB, `logEvent` en todos los eventos, Panel docente, exportar CSV | El CSV abre bien en Excel con tildes correctas (UTF-8 con BOM) |
| **5. Gamificación completa + PWA** | Jefe, expedientes, insignias, misión del curso, service worker | Instalada como PWA, funciona en modo avión |
| **6. (Opcional) Sync** | Backend mínimo que recibe eventos en lote cuando hay conexión | Los eventos offline llegan al servidor sin duplicarse |

## 12. Criterios de aceptación generales

- [ ] Ninguna pantalla depende de internet después de la primera carga.
- [ ] Cada respuesta genera exactamente un evento `respuesta` con todos los campos de 7.3.
- [ ] El motor nunca repite un ítem en la misma sesión si quedan ítems disponibles.
- [ ] Ninguna pista ni explicación aparece antes de que el estudiante responda (excepto las pistas pedidas).
- [ ] Agregar preguntas nuevas = solo editar JSON, sin tocar código.
- [ ] No se almacena ningún dato personal real del estudiante.

## 13. Ítems de ejemplo (semilla)

> Ítems escritos por el equipo con fines de prueba. Deben ser revisados por un docente de sociales antes de usarse con estudiantes (`validadoPorDocente: false`).

**PS-D2-001 — Pensamiento social**
Fuente (texto): "Doña Marta, campesina de una vereda de Yacuanquer, necesita una cirugía urgente. Su EPS lleva dos meses negando la autorización y su salud empeora."
Enunciado: ¿Qué mecanismo de la Constitución de 1991 le permite pedir a un juez la protección **inmediata** de su derecho fundamental?
- A. Acción popular — *No: protege derechos colectivos, como el ambiente o el espacio público.*
- **B. Acción de tutela** ✔
- C. Acción de cumplimiento — *No: sirve para exigir que una autoridad cumpla una ley o un acto administrativo.*
- D. Revocatoria del mandato — *No: es un mecanismo de participación para retirar a un gobernante elegido.*

Explicación: la tutela (artículo 86) protege derechos fundamentales de forma inmediata cuando son vulnerados o amenazados; la salud se ha protegido por esta vía cuando está en riesgo la vida o la dignidad.

**IAP-D2-001 — Interpretación y análisis de perspectivas**
Fuente (testimonios, situación ficticia):
- *Gerente de la empresa minera:* "El proyecto traerá 300 empleos y regalías para el municipio."
- *Líder de la junta de acción comunal:* "Si contaminan la quebrada, nos quedamos sin agua para los cultivos y el ganado."
- *Alcalde:* "Necesitamos los recursos, pero haremos una consulta con la comunidad."

Enunciado: ¿Qué preocupación defiende principalmente el líder comunal?
- A. Aumentar los ingresos del municipio — *No: ese es el argumento de la empresa y, en parte, del alcalde.*
- **B. Proteger el agua de la que depende la economía campesina** ✔
- C. Impedir cualquier tipo de desarrollo económico — *No: su testimonio no rechaza el desarrollo; se enfoca en el agua.*
- D. Garantizar que se haga una consulta — *No: eso lo propone el alcalde.*

**PRS-D2-001 — Pensamiento reflexivo y sistémico**
Fuente (tabla, datos ilustrativos):

| Año | Hectáreas de bosque en el municipio X | Hectáreas de potreros para ganado |
|---|---|---|
| 2010 | 5.000 | 2.000 |
| 2015 | 4.200 | 2.700 |
| 2020 | 3.500 | 3.400 |

Enunciado: ¿Cuál es la conclusión que **mejor** se apoya en la tabla?
- A. La ganadería es la única causa de la pérdida de bosque — *No: la tabla muestra que ambas cosas cambian juntas, pero no prueba que sea la única causa.*
- **B. A medida que disminuye el bosque, aumentan los potreros, lo que sugiere una relación entre ambos cambios** ✔
- C. En 2025 el bosque habrá desaparecido — *No: la tabla no permite predecir eso con certeza.*
- D. El número de habitantes del municipio aumentó — *No: la tabla no tiene datos de población.*
