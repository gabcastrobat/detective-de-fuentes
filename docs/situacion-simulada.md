# Situación simulada: una semana con Detective de Fuentes

Este documento muestra, paso a paso, cómo se usa el programa durante una semana en un grado 11.

> **Es una simulación.** La docente y los estudiantes son ficticios. Pero las pantallas y los datos **no son montajes**:
> salen de la app real, manejada desde el navegador con un reloj simulado (para que las fechas y los tiempos de respuesta sean
> creíbles) y con un perfil de aciertos para cada estudiante. Los números que aparecen aquí son los que la app calculó y registró.

## Personajes

| Quién | Código | Perfil |
|---|---|---|
| La docente de sociales | — | Prepara el celular del curso y revisa los resultados el viernes. |
| **Detective Tucán** 🦜 | `IEPLT-11A-14` | Fuerte en Pensamiento social; le cuesta analizar perspectivas. Abre todas las explicaciones. |
| **Detective Búho** 🦉 | `IEPLT-11A-03` | Muy bueno con testimonios y perspectivas; flojo en conceptos (Constitución, Estado). |
| **Detective Puma** 🐆 | `IEPLT-11A-22` | Le cuesta todo. Pide muchas pistas y casi nunca abre las explicaciones. |

El curso comparte celulares: los tres juegan en el mismo dispositivo, cada uno con su código.

---

## Lunes 7 de diciembre

### 7:15 a. m. — La docente prepara el celular

Antes de la clase, la docente abre **Acceso docente** por primera vez en ese celular. La app le pide crear un PIN; sin él
nadie puede entrar al panel ni ver las respuestas del banco. Lo bloquea y le pasa el celular al primer estudiante.

<p><img src="simulacion/01-pin-docente.jpg" width="260" alt="Pantalla para crear el PIN del docente"></p>

### 7:20 a. m. — Tucán entra a la agencia

Tucán escribe el código que le entregó la docente (`ieplt-11a-14`, en minúsculas; la app lo corrige). Como es su primera vez,
elige un **alias y un avatar de una lista cerrada**: no hay forma de escribir su nombre real.

<p><img src="simulacion/02-alias-avatar.jpg" width="260" alt="Elección de alias y avatar"></p>

### La prueba de ingreso

Son 9 casos cortos, 3 por división, sin pistas. Después de cada uno ve si acertó.

En el caso 7 aparece una **gráfica** (inflación y tasa de interés del Banco de la República) y Tucán la responde bien.
En el caso 8, una columna de opinión, se equivoca: la app le dice **por qué su opción no era correcta** y cuál era la correcta.
Abre la explicación (**+2 XP por aprender del error**) y ve también *cómo leer esa fuente*.

<p>
<img src="simulacion/03-caso-grafica.jpg" width="260" alt="Caso con gráfica de líneas">
<img src="simulacion/04-veredicto-error.jpg" width="260" alt="Veredicto de una respuesta incorrecta">
<img src="simulacion/05-explicacion.jpg" width="260" alt="Explicación y cómo leer la fuente">
</p>

Resultado: acertó 6 de 9. La app fija su punto de partida: **Archivo nivel 3, Testigos nivel 1, Conexiones nivel 2**.

<p><img src="simulacion/06-resultado-ingreso.jpg" width="260" alt="Niveles iniciales por división"></p>

### 7:33 a. m. — Primeros casos

En su primer caso normal pide una **pista**: le enseña a leer la fuente sin darle la respuesta, y el XP de ese caso baja a la mitad.
Juega 8 casos en total: dos rachas de 3 aciertos (+5 XP cada una), dos errores en los que abre la explicación.

<p><img src="simulacion/07-caso-con-pista.jpg" width="260" alt="Caso con una pista pedida"></p>

> **Lo que se notó aquí:** el motor le dio casos de Archivo (su división más fuerte) en vez de Testigos (la más débil).
> No es un error del motor: con solo 9 ítems en el banco, Testigos no tenía casos de nivel 1 en los expedientes abiertos y
> todo ya había salido en la prueba de ingreso. Por la misma razón, sus niveles no subieron ese día: los aciertos por
> debajo de su nivel no cuentan para subir. **El banco necesita más preguntas.**

### 7:47 a. m. — El interrogatorio final

Después de 8 casos aparece el botón **¡Interrogatorio final disponible!**: 5 preguntas, 90 segundos cada una, sin pistas.

<p>
<img src="simulacion/08-cuartel-jefe.jpg" width="260" alt="Cuartel con el interrogatorio disponible">
<img src="simulacion/09-interrogatorio.jpg" width="260" alt="Pregunta del interrogatorio con cronómetro">
</p>

La pregunta 2 es la del proyecto minero, **la misma que Tucán había fallado en la mañana**. Después de leer esa explicación,
ahora la acierta. Aprueba con **4 de 5** y desbloquea el **Expediente Participación**. En la revisión ve que falló otra vez
la pregunta sobre *supuestos* de un autor: es su punto débil.

<p>
<img src="simulacion/10-interrogatorio-superado.jpg" width="260" alt="Resultado del interrogatorio: 4 de 5">
<img src="simulacion/11-insignias.jpg" width="260" alt="Progreso de insignias">
</p>

Ya es **Agente** (241 XP). Mira cuánto le falta para cada insignia y cierra sesión.

---

## Martes 8 y miércoles 9

| Cuándo | Quién | Qué pasó |
|---|---|---|
| Martes 10:05 a. m. | **Búho** | Prueba de ingreso: Archivo 1, **Testigos 3**, Conexiones 2. Juega 10 casos, acierta 100 % en Testigos, llega a **Agente**. |
| Martes 2:30 p. m. | **Puma** | Prueba de ingreso: nivel 1 en todo. Juega 6 casos y pide **7 pistas**. Nunca abre una explicación. Sigue en Cadete. |
| Miércoles 7:20 a. m. | **Tucán** | Ahora tiene abierto el expediente que ganó el lunes, con casos de Testigos de su nivel. Racha de 5 (+15 XP), **sube a nivel 2 en Testigos** y gana la insignia **Constitucional**. |

El caso de Tucán muestra el ciclo completo del juego: el interrogatorio le abrió un expediente nuevo, ese expediente le dio
casos a su nivel y con ellos subió en su división más débil.

---

## Viernes 11 de diciembre, 3:00 p. m. — La docente revisa

La docente entra al panel con su PIN. Los tres estudiantes resolvieron **63 casos** esta semana (meta: 300).

<p>
<img src="simulacion/12-panel-docente.jpg" width="260" alt="Panel docente: misión del curso y tabla de estudiantes">
<img src="simulacion/13-panel-aciertos.jpg" width="260" alt="Panel docente: porcentaje de acierto por competencia">
</p>

| Estudiante | Niveles (PS · IAP · PRS) | XP | Casos | % PS | % IAP | % PRS | Pistas | Explicaciones |
|---|---|---|---|---|---|---|---|---|
| Búho | 1 · 3 · 2 | 209 | 19 | 43 % | 100 % | 83 % | 0 | 2 |
| Tucán | 3 · 2 · 2 | 338 | 29 | 100 % | 50 % | 78 % | 1 | 4 |
| Puma | 1 · 1 · 1 | 54 | 15 | 40 % | 20 % | 40 % | 7 | 0 |

Exporta [`resumen_estudiantes.csv`](simulacion/resumen_estudiantes.csv) (el archivo real de esta simulación) y `eventos.csv`,
con 96 eventos. Por ejemplo, el miércoles de Tucán quedó así (columnas recortadas):

```text
fecha_hora_colombia;evento;itemId;correcta;tiempoMs;nivelAntes;nivelDespues;xpGanado;detalle
2026-12-09 07:24:29;respuesta;IAP-D2-001;1;52299;1;2;30;
2026-12-09 07:24:29;subida_nivel;IAP-D2-001;;;1;2;;
2026-12-09 07:28:10;respuesta;IAP-D3-001;0;102301;2;2;2;
2026-12-09 07:29:27;respuesta;PS-D1-001;1;36301;3;3;10;
2026-12-09 07:29:27;insignia;;;;;;;constitucional
```

### Lo que la docente puede leer en los datos

- **Puma necesita acompañamiento:** pide pistas pero no abre las explicaciones (7 pistas, 0 explicaciones) y tarda más que
  los demás (89 s en promedio). La pista le ayuda a responder, pero no está aprendiendo del error. Vale la pena hablar con él y
  mostrarle el botón de la explicación.
- **Búho y Tucán se complementan:** uno es fuerte en perspectivas y el otro en conceptos. Trabajar en parejas puede ayudar a ambos.
- **Un tema para toda la clase:** la pregunta sobre *supuestos* (`IAP-D3-001`) solo la acertó el 50 % de las veces, y es
  la que más le cuesta a Tucán. Es un buen tema para una clase sobre cómo identificar supuestos en un texto de opinión.
- **Acierto por pregunta en el curso:**

  | Ítem | Acierto | | Ítem | Acierto | | Ítem | Acierto |
  |---|---|---|---|---|---|---|---|
  | PS-D1-001 | 80 % | | IAP-D1-001 | 75 % | | PRS-D1-001 | 89 % |
  | PS-D2-001 | 67 % | | IAP-D2-001 | 56 % | | PRS-D2-001 | 75 % |
  | PS-D3-001 | 33 % | | IAP-D3-001 | 50 % | | PRS-D3-001 | 0 % |

  Las preguntas de dificultad 3 son las más difíciles, como se esperaba. Las de PS y PRS de nivel 3 solo salieron en la
  prueba de ingreso, porque están en un expediente que nadie ha desbloqueado.

---

## Lo que la simulación reveló del programa

Usar la app como lo haría un curso real dejó tres hallazgos:

1. **El banco es demasiado pequeño.** Con 9 ítems, casi todos los casos se repiten (en `eventos.csv` aparecen con
   `motivo = cualquiera_disponible`) y los niveles casi no se mueven. Es lo más urgente antes de usarlo con estudiantes.
2. **Corregido:** en la explicación, la pista "¿qué otras causas…?" aparecía con minúscula.
3. **Corregido:** en el panel docente, en pantallas de celular, la columna del estudiante tapaba la de "% IAP" al desplazar la tabla.
