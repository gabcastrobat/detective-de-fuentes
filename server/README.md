# Servidor de sincronización (opcional)

Recibe los registros de todos los celulares cuando tienen internet y entrega los CSV consolidados.
Sin servidor la app funciona igual: cada celular guarda sus datos y el docente exporta en cada uno.

## Requisitos
- Node.js 24 (usa el módulo `node:sqlite` incluido en Node; probado con 24.18).
- Publicarlo detrás de **HTTPS** (la app instalada solo puede hablar con servidores HTTPS).

## Poner en marcha
```bash
npm install
npm run servidor:build          # genera dist-server/servidor.mjs
CLAVE_SYNC="una-clave-larga-y-secreta" ORIGENES="https://donde-esta-la-app" npm run servidor
```

| Variable | Uso | Por defecto |
|---|---|---|
| `CLAVE_SYNC` | Clave del colegio (mín. 12 caracteres). El docente la escribe en el panel de cada celular. | — (obligatoria) |
| `PUERTO` | Puerto HTTP | `8787` |
| `BASE_DATOS` | Archivo SQLite | `./datos/detective.sqlite` |
| `ORIGENES` | URL(s) de la app, separadas por coma (CORS) | `*` |

## En cada celular
Panel docente → "Servidor de sincronización" → dirección + clave → **Conectar**.
Desde ahí la app envía sola: al abrirse, al volver la conexión, unos segundos después de cada actividad y cada 2 minutos.

## Por qué no hay duplicados
- Cada evento tiene un `id` único (`sesión-número`) que es la clave primaria en el servidor.
- Cada envío es un *upsert*: reenviar el mismo lote (reintento, respuesta perdida) no crea filas; si el evento cambió en el celular (p. ej. abrió la explicación), se actualiza la misma fila.
- El celular marca un evento como enviado solo cuando el servidor lo confirma **y** si no cambió mientras tanto (`_rev`).

## API
| Método y ruta | Descripción |
|---|---|
| `GET /api/salud` | Sin clave. `{ ok: true }` |
| `POST /api/sincronizar` | `{ dispositivoId, eventos[], estudiantes[] }`, máx. 1000 eventos por lote |
| `GET /api/estado` | Conteos |
| `GET /api/eventos.csv?sep=;&grupo=11A` | CSV consolidado (UTF-8 con BOM) |
| `GET /api/resumen_estudiantes.csv?sep=;&grupo=11A` | Resumen consolidado |

Todo menos `/api/salud` requiere `Authorization: Bearer <CLAVE_SYNC>`.

## Datos personales (Ley 1581 de 2012)
El servidor solo recibe códigos anónimos y datos del juego; no recibe nombres, documentos ni correos.
Aun así, guarda datos de menores de edad: el semillero debe definir quién administra el servidor,
dónde se aloja, cuánto tiempo se conservan los datos y contar con la autorización de las familias.
Haz copias de `BASE_DATOS` con regularidad.
