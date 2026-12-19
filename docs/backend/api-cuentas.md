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

Devuelve el usuario de la sesión activa (RF-02, RNF-05). Lleva la cabecera `Authorization: Bearer <token>`. Es la operación protegida de referencia. La extensión la usa para rellenar el formulario de modificación de la cuenta (HU08-T02).

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `200` | Sesión activa | `{ "id", "firstName", "lastName", "email" }`, sin la contraseña ni el hash |
| `401` | Sin cabecera, con otro esquema, con un token que no existe, caducado o ya cerrado | `{ "message": "La sesión no es válida." }` |

### Modificación de la cuenta (HU08)

Contrato de HU08-T01 ([#145](https://github.com/candeladavila/AURA/issues/145)) para modificar los datos de la cuenta (RF-03, RNF-04 y RNF-05). Lo implementan HU08-T03 a HU08-T08 y lo usa el [formulario de la extensión](../ui/hu08-modificacion-cuenta.md). Hay dos operaciones: una para el nombre, los apellidos y el correo, y otra para la contraseña.

- Las dos llevan la cabecera `Authorization: Bearer <token>` y pasan por `requireSession`: sin sesión activa responden `401` y no cambian nada.
- Las dos son atómicas: si una parte no es válida o algo falla, no se guarda ninguna.
- Ninguna respuesta ni ningún log incluye la contraseña, la actual ni la nueva, ni el hash (RNF-02).
- Los errores usan el mismo formato que el registro: `{ "message", "field" }`, con mensajes fijos y sin el valor recibido.
- Cualquier campo de más responde `400`, como se explica en [Campos de más](#campos-de-más).

#### `PATCH /auth/me`

Modifica el nombre, los apellidos o el correo del usuario de la sesión (HU08-T03, T04, T05 y T08). El cuerpo lleva al menos uno de los tres campos y ningún otro. Los que no van no cambian.

```json
{ "lastName": "Byron", "email": "ada.byron@example.com" }
```

| Campo | Validación |
| :--- | :--- |
| `firstName` | Texto que no esté en blanco, de 100 caracteres como máximo. Las mismas reglas que el registro. |
| `lastName` | Texto que no esté en blanco, de 100 caracteres como máximo. Las mismas reglas que el registro. |
| `email` | Texto con formato de correo, de 254 caracteres como máximo. Las mismas reglas que el registro. No puede ser el correo de otra cuenta, sin distinguir mayúsculas. |

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `200` | Cambios guardados | `{ "id", "firstName", "lastName", "email" }` con los datos ya guardados, igual que `GET /auth/me` |
| `400` | Un campo no es válido | `{ "message": "Los datos de la cuenta no son válidos.", "field": "<campo>" }` |
| `400` | El cuerpo no es un objeto JSON, no trae ningún campo o trae otro campo (por ejemplo, `password`) | `{ "message": "Los datos de la cuenta no son válidos." }`, sin `field` |
| `409` | El correo es de otra cuenta, sin distinguir mayúsculas | `{ "message": "Ya existe una cuenta con ese correo." }` |
| `401` | Sin sesión activa | `{ "message": "La sesión no es válida." }` |

- Si hay varios campos no válidos, `field` indica uno solo, el primero que falla.
- En `400` y `409` no se guarda ningún campo, aunque los demás fueran válidos.
- Los cambios se guardan en PostgreSQL con una sola sentencia `UPDATE` (HU08-T08): se aplican todos o ninguno, y se leen igual tras reiniciar el backend.
- Los valores se guardan tal como llegan, como en el registro: no se recortan espacios ni se cambian mayúsculas.
- El usuario puede guardar su propio correo cambiando solo mayúsculas y minúsculas: no es «de otra cuenta», y se guarda con las mayúsculas nuevas.
- Enviar los mismos valores que ya tiene la cuenta no es un error: responde `200`.
- Al guardar se actualiza `users.updated_at`.

#### `PUT /auth/me/password`

Cambia la contraseña del usuario de la sesión (HU08-T06 y T07). Exige la contraseña actual.

```json
{ "currentPassword": "contraseña-inventada-segura", "newPassword": "otra-contraseña-inventada" }
```

| Campo | Validación |
| :--- | :--- |
| `currentPassword` | Texto de 256 caracteres como máximo. Tiene que coincidir con la contraseña de la cuenta. |
| `newPassword` | Texto que cumple la [política de contraseñas](#política-de-contraseñas). |

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `204` | Contraseña cambiada | — |
| `400` | Falta un campo, no es texto, `currentPassword` pasa de 256 caracteres o `newPassword` no cumple la política | `{ "message": "Los datos del cambio de contraseña no son válidos.", "field": "<campo>" }` |
| `400` | El cuerpo no es un objeto JSON o trae otro campo | `{ "message": "Los datos del cambio de contraseña no son válidos." }`, sin `field` |
| `403` | La contraseña actual no es correcta | `{ "message": "La contraseña actual no es correcta." }` |
| `401` | Sin sesión activa | `{ "message": "La sesión no es válida." }` |

- Primero se comprueba la sesión (`401`), después se valida el cuerpo (`400`), luego la contraseña actual (`403`) y, al final, se guarda. `requireSession` va en `onRequest`, como se explica en [Operaciones que exigen sesión activa](#operaciones-que-exigen-sesión-activa).
- La contraseña nueva se guarda como hash argon2id. Puede ser igual que la actual: la política no lo comprueba.
- En la misma transacción se cierran las demás sesiones abiertas del usuario (sin `revoked_at` y sin caducar): se rellena su `revoked_at` con la hora del cambio. Las que ya estaban cerradas conservan su fecha de cierre, y la sesión de la petición sigue activa. Si algo falla, no cambia ni la contraseña ni las sesiones.
- Al guardar se actualiza `users.updated_at`.
- La contraseña solo se sustituye si su hash sigue siendo el que se verificó. Si llegan a la vez dos cambios del mismo usuario, solo se aplica el primero. El segundo responde `401` si el primero cerró su sesión, o `403` si su sesión sigue abierta, porque su contraseña actual ya no lo es.
- Después del cambio, `POST /auth/login` acepta la contraseña nueva y responde `401` con la anterior.
- La contraseña actual incorrecta responde `403`, no `401`: el `401` significa que la sesión no vale, y la extensión no debe cerrar la sesión por un error al escribir la contraseña.

#### Campos de más

Fastify valida los cuerpos con ajv y, por defecto, borra sin avisar los campos que el esquema no declara (`removeAdditional: true`). Así, un campo de más no daría `400`: se descartaría y la operación seguiría.

Para que las operaciones respondan `400` ante cualquier campo de más, [`app.ts`](../../backend/src/app.ts) desactiva ese borrado en toda la API, con `removeAdditional: false` en la configuración de ajv, y los esquemas de las rutas con cuerpo declaran `additionalProperties: false`. El `400` no lleva `field`, porque el problema no es un campo concreto del contrato.

- `POST /auth/register` y `POST /auth/login` también responden `400` ante un campo de más, en lugar de descartarlo. El cuerpo es el de cada ruta: `{ "message": "Los datos de registro no son válidos." }` y `{ "message": "Los datos de inicio de sesión no son válidos." }`, sin `field`.
- El cambio de `app.ts` lo hizo HU08-T03 ([#147](https://github.com/candeladavila/AURA/issues/147)) al implementar la primera ruta de HU08. `PUT /auth/me/password` (HU08-T07) también declara `additionalProperties: false`.

#### Política de contraseñas

Una contraseña nueva es válida si es texto de **12 a 256 caracteres**. Es la regla que ya aplica el registro, y es como se exigen los requisitos de complejidad de RNF-04: por longitud. Se define una sola vez en el backend, en [`passwordPolicy.ts`](../../backend/src/auth/passwordPolicy.ts), y la usan el registro, el cambio de contraseña (HU08-T07) y la recuperación (HU13-T02), para que las tres apliquen la misma política.

#### Riesgos anotados para HU13

No se resuelven en HU08; se revisan en HU13, porque el correo es el canal de recuperación:

- `PATCH /auth/me` no pide la contraseña para cambiar el correo. Con una sesión robada se podría cambiar el correo y recuperar después la contraseña con él.
- `PUT /auth/me/password` no limita los intentos con la contraseña actual. Lo frena el coste de argon2id, pero no lo impide.

### Baja de la cuenta (HU06)

Contrato de la baja de la cuenta (RF-05, RNF-05, RNF-06). Lo fija HU06-T01 ([#138](https://github.com/candeladavila/AURA/issues/138)) y lo completan HU06-T02 a T05. La columna **Tarea** indica qué parte implementa cada una.

#### `DELETE /auth/me`

Da de baja la cuenta del usuario de la sesión. Lleva la cabecera `Authorization: Bearer <token>` y, para confirmar la identidad, la contraseña actual:

```json
{ "currentPassword": "contraseña-inventada-segura" }
```

| Respuesta | Cuándo | Cuerpo | Tarea |
| :--- | :--- | :--- | :--- |
| `204` | Cuenta eliminada | — | T01 |
| `401` | Sin sesión activa | `{ "message": "La sesión no es válida." }` | T01 |
| `400` | Falta `currentPassword`, no es texto o pasa de 256 caracteres | `{ "message": "Los datos de la baja no son válidos.", "field": "currentPassword" }` | T02 |
| `400` | El cuerpo no es un objeto JSON o trae otro campo ([Campos de más](#campos-de-más)) | `{ "message": "Los datos de la baja no son válidos." }`, sin `field` | T02 |
| `403` | La contraseña actual no es correcta | `{ "message": "La contraseña actual no es correcta." }` | T02 |

- Se borran el usuario, con el hash de su contraseña, y todas sus sesiones, abiertas o no (T01). Los demás datos del usuario en el backend, como los códigos de recuperación de HU13 cuando existan, se borran en cascada según la [política de borrado](modelo-er.md#baja-de-un-usuario-hu06) (T03): nada se anonimiza. Las [incidencias de secretos](#incidencias-de-secretos-hu04) de HU04 también se borran en cascada ([ADR-015](../adr/015-incidencias-en-el-backend.md)).
- La baja es atómica: se hace en una transacción y, si algo falla, responde `500` sin borrar nada (T03).
- Después de la baja, `POST /auth/login` con esas credenciales responde `401` igual que con un correo que no existe, y cualquier token anterior recibe `401` (T04).
- En `400`, `401` y `403` no se borra nada. Como en el cambio de contraseña, el `403` no es `401`: la sesión sigue valiendo y la extensión no la cierra por un error al escribir la contraseña.
- Primero se comprueba la sesión (`401`), después se valida el cuerpo (`400`) y, al final, la contraseña actual (`403`). `requireSession` se registra en `onRequest` por el motivo que se explica en [Operaciones que exigen sesión activa](#operaciones-que-exigen-sesión-activa) (T02).

En la extensión, el comando **AURA: Eliminar cuenta** pide confirmación en un diálogo modal (T01) y después la contraseña actual, en un campo que la oculta (T02). Si se cancela cualquiera de los dos pasos, no hace nada. Si la baja termina, lo comunica, y si falla, muestra el mensaje del backend o uno genérico; con la contraseña incorrecta, «La contraseña actual no es correcta.» (T01 y T02). Tras una baja correcta, borra la sesión guardada en `aura.session` (T04). Si el backend no responde, también la borra y avisa de que puede que la cuenta no se haya eliminado, para que el usuario inicie sesión y lo vuelva a intentar. Con cualquier respuesta de error del backend, como el `403`, conserva la sesión (T04). Solo cuando el backend confirma la baja, borra los datos guardados en el equipo: todos los chats de SQLite, sus mapeos de secretos de `SecretStorage` (RNF-13) y el historial de peticiones de HU11 (T05). Si ese borrado falla, avisa de que la cuenta se ha eliminado del servidor pero no los datos del equipo, ofrece **Reintentar** y no da la baja por terminada hasta conseguirlo. El borrado queda marcado como pendiente en `globalState` (`aura.pendingLocalDeletion`), fuera del llavero para que un fallo de `SecretStorage` no impida retomarlo, desde que el backend confirma la baja hasta que termina. Si el usuario cierra el aviso sin conseguirlo, o cierra VS Code a medias, el comando le indica que vuelva a ejecutarlo. La siguiente ejecución retoma el borrado sin pedir confirmación ni contraseña y sin llamar al backend, porque la cuenta ya no existe. Si el backend confirma la baja pero no se puede borrar `aura.session`, la baja se da por hecha y la sesión se vuelve a borrar dentro de la limpieza local, con su reintento. Si no se puede guardar la marca de pendiente, la limpieza se intenta igualmente; si además el usuario deja de reintentar, el aviso indica que no se podrá retomar. El historial de peticiones se borra con `ChatHistory.deleteAllRequests()`, sobre el almacén en SQLite de HU11-T02. Si el backend rechaza la baja o no responde, no borra ningún dato local.

### Operaciones que exigen sesión activa

`/auth/logout`, `/auth/me` (`GET`, `PATCH` y `DELETE`) y `/auth/me/password` pasan por el pre-handler `requireSession` ([`requireSession.ts`](../../backend/src/auth/requireSession.ts)): sin una sesión que exista, no haya caducado y no esté cerrada, responden `401` y no ejecutan la operación. La baja de la cuenta (HU06) y `POST /incidents` (HU04) también lo usan.

En las operaciones con cuerpo (`PATCH /auth/me`, `DELETE /auth/me`, `PUT /auth/me/password` y `POST /incidents`), `requireSession` se registra en `onRequest`, no en `preHandler`: Fastify valida el cuerpo antes del `preHandler`, y así una petición sin sesión responde `401` aunque su cuerpo no sea válido.

### Errores comunes

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `400` | El cuerpo no es un objeto JSON | `{ "message": "<mensaje de la ruta>" }`, sin `field` |
| `400`, `413`… | JSON roto, cuerpo vacío o de más de 1 MB: el código del propio error del cliente | `{ "message": "La petición no es válida." }` |
| `404` | La ruta no existe | `{ "message": "La ruta no existe." }` |
| `500` | Cualquier otro fallo | `{ "message": "Se ha producido un error interno." }` |

## Recuperación de contraseña

Contrato de RF-04, acordado en HU13-T01. HU13-T02 implementa las rutas ([`passwordResetRoutes.ts`](../../backend/src/auth/passwordResetRoutes.ts)), la migración y el comando de la extensión, y HU13-T03, el envío del correo por SMTP ([`smtpPasswordResetMailer.ts`](../../backend/src/mail/smtpPasswordResetMailer.ts)). Cómo se envía el correo lo decide el [ADR-013](../adr/013-envio-de-correo.md).

### Flujo

Todo el flujo ocurre en el comando de la paleta **AURA: Recuperar contraseña**, sin páginas web:

1. El usuario escribe su correo y la extensión llama a `POST /auth/password-reset/request`.
2. Si el correo está registrado, el backend genera un código de un solo uso, guarda solo su SHA-256 y envía el código por correo. Si no lo está, no hace nada. La respuesta es la misma en los dos casos.
3. El usuario pega el código del correo y escribe la contraseña nueva, en campos que la ocultan. La extensión llama a `POST /auth/password-reset/confirm`.
4. Si el código es válido, el backend guarda el hash argon2id de la contraseña nueva, marca el código como usado y cierra todas las sesiones abiertas del usuario. El usuario inicia sesión con la contraseña nueva y conserva sus datos.

| Regla | Valor |
| :--- | :--- |
| Código | 32 bytes aleatorios en base64url (43 caracteres), como el token de sesión. Se pega en VS Code, no es un enlace. |
| Caducidad | **30 minutos** desde la solicitud |
| Usos | Uno. Después del cambio, el código ya no vale. |
| Códigos por usuario | Como mucho uno sin usar: una solicitud nueva anula los anteriores, y un índice único parcial lo garantiza aunque lleguen dos solicitudes a la vez. La solicitud que pierde no emite código ni se registra como error. |
| Espera entre códigos | 60 segundos: si el usuario pidió un código hace menos, no se emite otro ni se envía correo. La respuesta es la misma. |
| Sesiones | Al restablecer la contraseña se cierran todas las sesiones abiertas del usuario, por si alguien con la contraseña anterior tenía una. |
| Almacenamiento | Solo el SHA-256 del código. El código en claro solo existe en el correo y en la llamada a la interfaz de envío. |

### `POST /auth/password-reset/request`

Pide un código de recuperación (RF-04). No exige sesión.

```json
{ "email": "ada@example.com" }
```

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `202` | El correo tiene formato válido, **esté registrado o no** | `{ "message": "Si el correo está registrado, recibirás un código para restablecer la contraseña." }` |
| `400` | Falta el correo, no es texto, no tiene formato válido o pasa de 254 caracteres | `{ "message": "Los datos de recuperación no son válidos.", "field": "email" }` |
| `400` | El cuerpo no es un objeto JSON o trae otro campo ([Campos de más](#campos-de-más)) | `{ "message": "Los datos de recuperación no son válidos." }`, sin `field` |

- El correo se compara sin distinguir mayúsculas, como en el inicio de sesión.
- La respuesta no revela si el correo está registrado: el `202` es idéntico, y el `400` solo depende del formato.
- La ruta solo busca al usuario, algo que hace en los dos casos, y responde. Emitir el código y enviar el correo ocurre después de responder, así que ni el tiempo de respuesta ni un fallo, aunque sea síncrono, delatan las cuentas que existen. Si algo falla, se registra solo el tipo de error, como en el resto de errores internos.

### `POST /auth/password-reset/confirm`

Fija una contraseña nueva con el código recibido (RF-04). No exige sesión: el código hace de prueba de identidad.

```json
{ "token": "<código de 43 caracteres>", "newPassword": "otra-contraseña-inventada" }
```

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `204` | Contraseña cambiada | — |
| `400` | Falta un campo, no es texto, `token` pasa de 256 caracteres o `newPassword` no cumple la [política de contraseñas](#política-de-contraseñas) | `{ "message": "Los datos de recuperación no son válidos.", "field": "<campo>" }` |
| `400` | El cuerpo no es un objeto JSON o trae otro campo ([Campos de más](#campos-de-más)) | `{ "message": "Los datos de recuperación no son válidos." }`, sin `field` |
| `400` | El código no existe, ha caducado, ya se usó o fue anulado por uno posterior | `{ "message": "El código no es válido o ha caducado." }` |

- La [política de contraseñas](#política-de-contraseñas) es la misma que al registrarse y al cambiar la contraseña con sesión iniciada (RNF-04): de 12 a 256 caracteres, definida una sola vez en el backend.
- La política se comprueba antes que el código, sin consultar la base de datos.
- Antes de calcular el hash argon2 de la contraseña nueva se comprueba, con una consulta barata, que el código vale. Un código inventado o caducado no cuesta CPU. El código se gasta después de forma atómica dentro de la transacción.
- En cualquier `400` no se cambia nada: ni la contraseña, ni el código, ni las sesiones.
- El mensaje del código es el mismo en todos los casos, para no revelar si un código existió.

### Datos de recuperación

La tabla `password_reset_tokens` se crea con [`002_create_password_reset_tokens.sql`](../../backend/db/migrations/002_create_password_reset_tokens.sql):

| Campo | Tipo | Regla |
| :--- | :--- | :--- |
| `id` | UUID | Clave primaria generada por la base de datos. |
| `user_id` | UUID | Obligatorio. Clave ajena a `users` con `ON DELETE CASCADE`: los códigos se borran al borrar el usuario (HU06, RNF-06). |
| `token_hash` | texto | Obligatorio y único. SHA-256 del código; nunca el código en claro (RNF-02). |
| `created_at` | fecha y hora con zona | Momento de la solicitud. Sirve para la espera de 60 segundos entre códigos. |
| `expires_at` | fecha y hora con zona | Obligatorio. `created_at` más 30 minutos. |
| `used_at` | fecha y hora con zona | Se rellena al usar el código o al anularlo una solicitud posterior. Un código es válido si es nulo y `expires_at` no ha pasado. |

### Interfaz de envío del correo

Las rutas envían el correo a través de esta interfaz ([`passwordResetMailer.ts`](../../backend/src/mail/passwordResetMailer.ts)), que se pasa a `buildApp` en la opción `mailer`. HU13-T02 la prueba con un envío simulado y HU13-T03 la implementa por SMTP ([ADR-013](../adr/013-envio-de-correo.md)).

**Sin `mailer`, las dos rutas de recuperación no se registran y responden `404`.** Así el backend nunca escribe el código en un log a falta de servidor de correo (RNF-02).

```ts
export interface PasswordResetMail {
  /** Dirección del usuario, tal como está guardada. */
  to: string;
  /** Nombre del usuario, para el saludo. */
  firstName: string;
  /** Código en claro. Solo existe aquí y en el correo. */
  token: string;
  /** Fin de validez del código. */
  expiresAt: Date;
}

export interface PasswordResetMailer {
  /** Envía el correo con el código. Rechaza la promesa si no se pudo enviar. */
  sendPasswordReset(mail: PasswordResetMail): Promise<void>;
}
```

- Solo se llama cuando el correo está registrado.
- La implementación no escribe en logs ni el código ni la dirección de correo (RNF-02).
- El correo incluye el código, su caducidad y un aviso de que se ignore si el usuario no pidió el cambio. Nunca incluye la contraseña.
- Una prueba de contrato en HU13-T02 fija estos campos. Si HU13-T03 necesita cambiarlos, se acuerda antes y se actualiza este apartado.

### Envío por SMTP

HU13-T03 implementa la interfaz por SMTP con `nodemailer` ([ADR-013](../adr/013-envio-de-correo.md)). El servidor se configura en `backend/.env`:

| Variable | Valor |
| :--- | :--- |
| `SMTP_HOST` | Servidor SMTP. Sin ella no se crea el envío y las rutas de recuperación responden `404`. Solo admite `127.0.0.1`, `::1` o `localhost`: el envío va sin TLS y no puede salir del equipo. |
| `SMTP_PORT` | Puerto SMTP, entero de 1 a 65535. Con Mailpit, `1025`. |
| `MAIL_FROM` | Dirección del remitente, por ejemplo `no-reply@aura.localhost`. |

- Con `SMTP_HOST` definida, el backend no arranca si `SMTP_PORT` o `MAIL_FROM` no son válidos o si el servidor no es local. El mensaje de error nunca repite el valor recibido.
- El correo, en texto plano, saluda al usuario por su nombre y lleva el código, la fecha y hora en que caduca (en UTC) y el aviso de que lo ignore si no pidió el cambio.
- Si el envío falla, la promesa se rechaza con un `PasswordResetMailError` de mensaje fijo, que solo conserva el código del transporte (por ejemplo, `ESOCKET`). La respuesta del servidor SMTP, que suele repetir la dirección, no se conserva. Así el log de la ruta solo registra `PasswordResetMailError` y ese código, sin el código de recuperación ni la dirección (RNF-02).

### Riesgos conocidos

Ningún criterio de HU13 los resuelve. Quedan anotados para una historia futura:

- Por usuario, la espera de 60 segundos limita los correos que se pueden enviar. No se limitan las solicitudes por dirección IP ni las de `/confirm`: en local no tiene impacto y lo decidirá el ADR de un despliegue público ([ADR-013](../adr/013-envio-de-correo.md)).
- Los dos [riesgos anotados en HU08](#riesgos-anotados-para-hu13) siguen abiertos. El primero afecta a la recuperación: si alguien cambia el correo con una sesión robada, el código de recuperación llega al correo nuevo. Una medida posible es avisar al correo anterior cuando se cambia.

## Incidencias de secretos (HU04)

Contrato de RF-14, fijado por HU04-T02 ([#135](https://github.com/candeladavila/AURA/issues/135)). Las incidencias se guardan en el backend según el [ADR-015](../adr/015-incidencias-en-el-backend.md). HU04-T02 implementa la recepción ([`incidentRoutes.ts`](../../backend/src/incidents/incidentRoutes.ts)) y la migración. HU04-T01 ([#134](https://github.com/candeladavila/AURA/issues/134)) envía las incidencias desde la extensión, y HU04-T03 ([#136](https://github.com/candeladavila/AURA/issues/136)) las devuelve y las muestra.

Una incidencia dice que en un envío se interceptó al menos un secreto de un tipo, y cuándo. **Nunca lleva el valor del secreto, el marcador ni el prompt** (RNF-01, [ADR-005](../adr/005-deteccion-y-enmascarado-de-secretos.md)): ni en la petición, ni en la base de datos, ni en los logs.

### `POST /incidents`

Registra una incidencia del usuario de la sesión (RF-14). Lleva la cabecera `Authorization: Bearer <token>`. La extensión envía una por cada tipo de secreto interceptado en una petición, justo después del enmascarado.

```json
{ "credentialType": "github-token", "detectedAt": "2026-12-14T10:30:00.000Z" }
```

| Campo | Validación |
| :--- | :--- |
| `credentialType` | Uno de los tipos del [catálogo de detección](#tipos-de-credencial). Cualquier otro texto se rechaza. |
| `detectedAt` | Fecha y hora de la detección en formato ISO 8601 con zona horaria (`date-time`). No puede ser posterior al momento en que la recibe el backend. |

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `201` | Incidencia guardada | `{ "id", "credentialType", "detectedAt" }` |
| `400` | Falta un campo, no es texto, el tipo no es del catálogo, la fecha no tiene formato `date-time` o es futura | `{ "message": "Los datos de la incidencia no son válidos.", "field": "<campo>" }` |
| `400` | El cuerpo no es un objeto JSON o trae otro campo ([Campos de más](#campos-de-más)) | `{ "message": "Los datos de la incidencia no son válidos." }`, sin `field` |
| `401` | Sin sesión activa | `{ "message": "La sesión no es válida." }` |

- El usuario de la incidencia es el de la sesión: el cuerpo no lo indica.
- Primero se comprueba la sesión (`401`) y después se valida el cuerpo (`400`): `requireSession` va en `onRequest`, como en las demás [operaciones con cuerpo](#operaciones-que-exigen-sesión-activa).
- En `400` y `401` no se guarda nada. Ninguna respuesta repite el valor recibido.
- **Sin sesión** no se registra la incidencia. La extensión no necesita llamar a la ruta si no hay sesión, y no la guarda para más tarde.
- **Si el backend no responde**, la extensión guarda la incidencia en su [cola local](#cola-local-de-la-extensión) y la envía después.
- En ningún caso se retiene el prompt: se envía igualmente al proveedor (HU04-T01).
- Dos incidencias iguales no se agrupan: cada llamada guarda una.

### `GET /incidents`

Devuelve las incidencias de la cuenta autenticada, de más reciente a más antigua. Usa `Authorization: Bearer <token>`. El servidor obtiene la identidad de la sesión.

La consulta acepta el intervalo opcional `from` y `to`. Ambos parámetros deben estar presentes si se usa uno, deben ser fechas ISO 8601 con zona horaria y el inicio debe ser anterior al fin. El inicio es inclusivo y el fin exclusivo. La extensión convierte el día local elegido en el intervalo entre sus dos medianoches.

| Respuesta | Cuándo | Cuerpo |
| :--- | :--- | :--- |
| `200` | Sesión activa | `{ "incidents": [{ "credentialType", "detectedAt" }] }`; la lista está vacía si no hay incidencias en el intervalo. |
| `400` | Intervalo inválido o parámetros no admitidos | `{ "message": "El intervalo de fechas no es válido." }`, con `field` cuando se identifica un campo inválido. |
| `401` | Sin sesión activa | `{ "message": "La sesión no es válida." }` |

La respuesta envía `detectedAt` en UTC y `Cache-Control: no-store`. El listado solo contiene el tipo de credencial y el instante. La vista nativa **Incidencias de secretos** se abre desde **Cuenta → Ver incidencias de secretos** y muestra cada instante en la zona horaria local de VS Code.

### Cola local de la extensión

Contrato de la cola que implementa HU04-T01, acordado con su responsable. Guarda las incidencias que no se han podido entregar porque el backend no respondía ([ADR-015](../adr/015-incidencias-en-el-backend.md)).

| Regla | Valor |
| :--- | :--- |
| Qué guarda | Por cada incidencia, el `credentialType` y el `detectedAt` que se iban a enviar, y el SHA-256 del token de la sesión. Nunca el valor del secreto, el marcador, el prompt ni el token (RNF-01, RNF-02). |
| Dónde | En el SQLite de la extensión, a través del módulo de persistencia ([ADR-003](../adr/003-base-de-datos-local.md)). |
| Cuándo se encola | Solo si hay sesión y el backend no responde: error de red, tiempo de espera agotado o respuesta `5xx`. |
| Cuándo no se encola | Sin sesión, con `400` (los datos no van a ser válidos después) o con `401` (la sesión ya no vale). |
| Cuándo se vacía | En el siguiente intento de enviar una incidencia con conexión, y al arrancar la extensión con sesión. Se envían en el orden en que se detectaron, con el mismo `detectedAt`. Cada una sale de la cola al recibir `201` o `400`. Con otro fallo de conexión, la cola se conserva para la siguiente vez. |
| A qué sesión pertenece | A la sesión abierta cuando se detectó. Cada incidencia de la cola guarda el SHA-256 del token de esa sesión, nunca el token. Antes de enviar, la extensión lo compara con el SHA-256 del token actual. Si no coinciden (la sesión se cerró, caducó o cambió por otra) o si llega un `401`, la cola se borra sin enviar: así nunca se atribuye una incidencia a otra cuenta. |
| Baja de la cuenta | La cola se vacía con los demás datos locales. El borrado de HU06-T05 (`deleteLocalAccountData`, en [`localAccountData.ts`](../../src/account/localAccountData.ts)) ya está integrado y no conoce la cola, así que HU04-T01 la añade a ese borrado al crearla (RNF-06). |

- Las incidencias de la cola se envían con `POST /incidents`, igual que las demás. El backend no las distingue.
- `detectedAt` es la fecha de la detección, no la del envío, así que una incidencia de la cola llega con una fecha pasada, y eso es válido.
- Si se pierde la respuesta de un envío que el backend sí guardó, al reintentarlo queda duplicada: el backend no agrupa incidencias iguales. Es un caso raro y se acepta.

### Tipos de credencial

Son los identificadores del catálogo de detección de la extensión ([`secret-patterns.ts`](../../src/masking/secret-patterns.ts)) y `known-secret`, que es una API Key guardada en AURA. El backend tiene su propia copia en [`credentialTypes.ts`](../../backend/src/incidents/credentialTypes.ts), y una prueba de contrato comprueba que las dos listas coinciden. Si se añade un tipo al catálogo, hay que añadirlo también en el backend.

### Datos de las incidencias

La tabla `secret_incidents` se crea con [`003_create_secret_incidents.sql`](../../backend/db/migrations/003_create_secret_incidents.sql):

| Campo | Tipo | Regla |
| :--- | :--- | :--- |
| `id` | UUID | Clave primaria generada por la base de datos. |
| `user_id` | UUID | Obligatorio. Clave ajena a `users` con `ON DELETE CASCADE`: las incidencias se borran al borrar el usuario (HU06, RNF-06). |
| `credential_type` | texto | Obligatorio. Tipo del catálogo; nunca el valor del secreto (RNF-01). |
| `detected_at` | fecha y hora con zona | Obligatorio. Fecha y hora de la detección. |

## Logs

Cada petición registra solo el método, el patrón de la ruta (nunca la URL recibida, que puede llevar una consulta) y el código de respuesta. Las rutas que no existen se registran como `(ruta desconocida)`. Los errores internos registran el tipo y el código, nunca el mensaje ni el detalle (RNF-02).

## Arrancar el backend en local

Necesitas Docker con Compose y [mkcert](https://github.com/FiloSottile/mkcert).

1. Crea `backend/.env` a partir de `backend/.env.example` con tu propia contraseña local. Usa la misma en `POSTGRES_PASSWORD` y en `DATABASE_URL`. Deja `SMTP_HOST`, `SMTP_PORT` y `MAIL_FROM` como vienen para enviar los correos de recuperación a Mailpit.
2. Genera el certificado local. mkcert instala su autoridad en el sistema, así que el navegador y la extensión confiarán en él:

   ```bash
   mkcert -install
   mkdir -p backend/certs
   mkcert -cert-file backend/certs/localhost.pem -key-file backend/certs/localhost-key.pem localhost 127.0.0.1
   ```

   Los ficheros `.pem` no se versionan.
3. Levanta la base de datos, Mailpit y el backend:

   ```bash
   docker compose -f backend/compose.yaml up -d
   cd backend
   npm ci
   npm run build
   npm start
   ```

4. Los correos de recuperación no salen del equipo: léelos en la web de Mailpit, en <http://127.0.0.1:8025>.

> **En Windows**, no selecciones texto en la consola donde corre el backend. Con el modo de edición rápida activado, seleccionar texto congela el proceso en cuanto escribe una línea de log, y las peticiones se quedan esperando hasta que la extensión dice *«No se pudo conectar con el servidor de cuentas.»*. Pulsa `Esc` para quitar la selección, o desactiva *Modo de edición rápida* en las propiedades de la consola.

## Usar la cuenta desde la extensión

Comandos de la paleta: **AURA: Crear cuenta**, **AURA: Iniciar sesión**, **AURA: Cerrar sesión**, **AURA: Modificar cuenta**, **AURA: Eliminar cuenta** y **AURA: Recuperar contraseña** ([`src/account/`](../../src/account/)). **AURA: Eliminar cuenta** se explica en [Baja de la cuenta](#baja-de-la-cuenta-hu06). **AURA: Modificar cuenta** sigue el [diseño del formulario](../ui/hu08-modificacion-cuenta.md). Carga los datos actuales con `GET /auth/me` (HU08-T02), guarda el nombre, los apellidos y el correo con `PATCH /auth/me`, enviando solo los que han cambiado, y cambia la contraseña con `PUT /auth/me/password` (HU08-T09). Cada respuesta de error se muestra con su mensaje del diseño, sin el texto del servidor. Sin sesión, o con la sesión caducada, lo indica con **Iniciar sesión**: al cargar no abre el formulario y al guardar lo cierra. Un `401` no borra la sesión local.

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
