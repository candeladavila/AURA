# API del backend de cuentas

API REST del backend de cuentas (HU01-T02, [ADR-002](../adr/002-arquitectura-cliente-servidor.md)). Es el contrato para la verificación de sesión (HU01-T03) y para la extensión. El código está en [`backend/src/`](../../backend/src/) y los datos, en el [modelo de datos](modelo-er.md).

- **Solo HTTPS.** El servidor no tiene puerto HTTP y no arranca sin certificado y clave TLS (RNF-03).
- **Solo en local.** Escucha en `127.0.0.1`, en el puerto `PORT` (8443 por defecto).
- **Cuerpos en JSON.** Los campos no se convierten de tipo: un número no vale como correo ni como contraseña.
- **Errores con mensaje fijo.** Ninguna respuesta incluye la contraseña, el token, el hash ni el detalle de un error de PostgreSQL.

## Endpoints

### `POST /auth/register`

Crea un usuario (RF-01).

```json
{ "firstName": "Ada", "lastName": "Lovelace", "email": "ada@example.com", "password": "contraseña-inventada-segura" }
```

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `201` | Usuario creado | `{ "id", "firstName", "lastName", "email" }`, sin la contraseña ni el hash |
| `400` | Falta un campo, el nombre o los apellidos están en blanco o pasan de 100 caracteres, el correo no tiene formato válido o pasa de 254, o la contraseña tiene menos de 12 o más de 256 caracteres | `{ "message": "Los datos de registro no son válidos.", "field": "<campo>" }` |
| `409` | Ya existe una cuenta con ese correo, sin distinguir mayúsculas | `{ "message": "Ya existe una cuenta con ese correo." }` |

La contraseña se guarda como hash argon2id. En `400` y `409` no se crea nada.

### `POST /auth/login`

Abre una sesión (RF-02).

```json
{ "email": "ada@example.com", "password": "contraseña-inventada-segura" }
```

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `200` | Credenciales correctas | `{ "token": "<43 caracteres base64url>", "expiresAt": "<fecha ISO 8601>" }` |
| `400` | Falta el correo o la contraseña, no son texto o son demasiado largos (254 y 256 caracteres) | `{ "message": "Los datos de inicio de sesión no son válidos.", "field": "<campo>" }` |
| `401` | El correo no existe o la contraseña no es correcta | `{ "message": "Correo o contraseña incorrectos." }` |

- El correo se compara sin distinguir mayúsculas.
- El `401` es idéntico en los dos casos. Si el correo no existe, se comprueba igualmente un hash de relleno, para que el tiempo de respuesta no revele qué correos están registrados.
- El token caduca a los **60 minutos** y no se renueva. El backend solo guarda su SHA-256 (`sessions.token_hash`); el token en claro solo lo tiene el cliente.

### `POST /auth/logout`

Cierra la sesión (RF-02). Lleva la cabecera `Authorization: Bearer <token>` y no tiene cuerpo.

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `204` | Sesión cerrada: se rellena `revoked_at` | — |
| `401` | Sin cabecera, con otro esquema, con un token que no existe, caducado o ya cerrado | `{ "message": "La sesión no es válida." }` |

Después de cerrar la sesión, cualquier petición con ese token recibe `401`.

### `GET /auth/me`

Devuelve el usuario de la sesión activa (RF-02, RNF-05). Lleva la cabecera `Authorization: Bearer <token>`. Es la operación protegida de referencia; la extensión todavía no la usa.

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `200` | Sesión activa | `{ "id", "firstName", "lastName", "email" }`, sin la contraseña ni el hash |
| `401` | Sin cabecera, con otro esquema, con un token que no existe, caducado o ya cerrado | `{ "message": "La sesión no es válida." }` |

### Operaciones que exigen sesión activa

`/auth/logout` y `/auth/me` pasan por el pre-handler `requireSession` ([`requireSession.ts`](../../backend/src/auth/requireSession.ts)): sin una sesión que exista, no haya caducado y no esté cerrada, responden `401` y no ejecutan la operación. Las operaciones de cuenta de otras historias (HU06, HU08) deben usarlo también.

### Errores comunes

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `400` | El cuerpo no es un objeto JSON | `{ "message": "<mensaje de la ruta>" }`, sin `field` |
| `400`, `413`… | JSON roto, cuerpo vacío o de más de 1 MB: el código del propio error del cliente | `{ "message": "La petición no es válida." }` |
| `404` | La ruta no existe | `{ "message": "La ruta no existe." }` |
| `500` | Cualquier otro fallo | `{ "message": "Se ha producido un error interno." }` |

## Logs

Cada petición registra solo el método, el patrón de la ruta (nunca la URL recibida, que puede llevar una consulta) y el código de respuesta. Las rutas que no existen se registran como `(ruta desconocida)`. Los errores internos registran el tipo y el código, nunca el mensaje ni el detalle (RNF-02).

## Arrancar el backend en local

Necesitas Docker con Compose y [mkcert](https://github.com/FiloSottile/mkcert).

1. Crea `backend/.env` a partir de `backend/.env.example` con tu propia contraseña local. Usa la misma en `POSTGRES_PASSWORD` y en `DATABASE_URL`.
2. Genera el certificado local. mkcert instala su autoridad en el sistema, así que el navegador y la extensión confiarán en él:

   ```bash
   mkcert -install
   mkdir -p backend/certs
   mkcert -cert-file backend/certs/localhost.pem -key-file backend/certs/localhost-key.pem localhost 127.0.0.1
   ```

   Los ficheros `.pem` no se versionan.
3. Levanta la base de datos y el backend:

   ```bash
   docker compose -f backend/compose.yaml up -d
   cd backend
   npm ci
   npm run build
   npm start
   ```

> **En Windows**, no selecciones texto en la consola donde corre el backend. Con el modo de edición rápida activado, seleccionar texto congela el proceso en cuanto escribe una línea de log, y las peticiones se quedan esperando hasta que la extensión dice *«No se pudo conectar con el servidor de cuentas.»*. Pulsa `Esc` para quitar la selección, o desactiva *Modo de edición rápida* en las propiedades de la consola.

## Usar la cuenta desde la extensión

Comandos de la paleta: **AURA: Crear cuenta**, **AURA: Iniciar sesión** y **AURA: Cerrar sesión** ([`src/account/`](../../src/account/)).

- La dirección del backend se configura en `aura.accounts.url` (por defecto `https://localhost:8443`). Solo se admite HTTPS.
- El token de sesión y su caducidad se guardan cifrados en el `SecretStorage` de VS Code (`aura.session`), nunca en la configuración ni en los logs. Al cerrar sesión se borran aunque el backend no responda.
- La sesión guarda también el origen HTTPS del servidor que la emitió. Si cambia `aura.accounts.url`, la sesión anterior se borra en local sin enviar su token al servidor nuevo.
- Una sesión caducada, con una fecha no válida o con un valor dañado en `aura.session` se trata como «sin sesión» y se borra al iniciar o cerrar sesión. Cerrar sesión sin una sesión vigente avisa de que no hay ninguna abierta.
- Si se inicia sesión con otra ya abierta, la anterior se revoca en el backend después de abrir la nueva; si el nuevo inicio falla, se conserva la anterior.
- Tras `mkcert -install`, VS Code confía en el certificado del backend sin configurar nada más. El transporte se elige según la versión de VS Code ([`selectTransport.ts`](../../src/account/selectTransport.ts)), porque ninguno de los dos funciona en todas:

  | VS Code | Transporte | Por qué no el otro |
  | :--- | :--- | :--- |
  | Con el ajuste `http.fetchAdditionalSupport` (versiones recientes, por ejemplo 1.149) | `fetch` | En Windows, `node:https` recibe el código de la respuesta pero pierde el cuerpo: otra parte de VS Code lo lee antes. |
  | Sin ese ajuste (1.95, la versión mínima) | `node:https` | `fetch` no usa los certificados del sistema y rechaza el certificado local. |

  Comprobado en VS Code 1.95 y 1.149 en Linux y en 1.149 en Windows.
- Si el backend responde correctamente pero sin los datos esperados (por ejemplo, un inicio de sesión sin token), la extensión lo trata como un error y no guarda ninguna sesión.

Sin `DATABASE_URL`, `TLS_CERT_PATH` o `TLS_KEY_PATH`, o con un `PORT` que no sea un entero entre 1 y 65535, el backend no arranca y lo indica con un mensaje.
