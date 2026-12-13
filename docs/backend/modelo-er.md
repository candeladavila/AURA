# Modelo de datos del backend de cuentas

Base de datos de usuarios del backend de cuentas (HU01-T01, [ADR-002](../adr/002-arquitectura-cliente-servidor.md)). Solo guarda datos de cuenta: los prompts, los chats y los secretos se quedan en el equipo del desarrollador.

El esquema se crea con las migraciones de [`backend/db/migrations/`](../../backend/db/migrations/) (`001_create_users_and_sessions.sql` y `002_create_password_reset_tokens.sql`) y lo prueba [`backend/db/schema.test.ts`](../../backend/db/schema.test.ts).

```mermaid
erDiagram
    users ||--o{ sessions : "inicia"
    users ||--o{ password_reset_tokens : "pide"
    users {
        uuid id PK
        text first_name
        text last_name
        text email UK "único sin distinguir mayúsculas"
        text password_hash "solo hash argon2id"
        timestamptz created_at
        timestamptz updated_at
    }
    sessions {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz created_at
        timestamptz expires_at
        timestamptz revoked_at "nulo mientras la sesión está activa"
    }
    password_reset_tokens {
        uuid id PK
        uuid user_id FK "se borra con el usuario"
        text token_hash UK
        timestamptz created_at
        timestamptz expires_at
        timestamptz used_at "nulo mientras el código vale"
    }
```

## Usuario (`users`)

Perfil y credenciales de acceso (RF-01). Los campos de perfil son los que RF-03 permite modificar: nombre, apellidos y correo.

| Campo | Tipo | Regla |
| :--- | :--- | :--- |
| `id` | UUID | Clave primaria generada por la base de datos. |
| `first_name` | texto | Obligatorio. |
| `last_name` | texto | Obligatorio. |
| `email` | texto | Obligatorio. Único sin distinguir mayúsculas (índice sobre `lower(email)`), porque identifica al usuario al iniciar sesión (RNF-04). |
| `password_hash` | texto | Obligatorio. Un `CHECK` solo admite valores con el prefijo de un hash argon2id en formato PHC (`$argon2id$…`), como red de seguridad frente a guardar la contraseña en claro (RNF-02). Generar el hash corresponde a la aplicación. |
| `created_at`, `updated_at` | fecha y hora con zona | Fecha de alta y de última modificación. La aplicación actualiza `updated_at` al modificar el usuario. |

## Sesión (`sessions`)

Sesiones abiertas al iniciar sesión (RF-02). Permiten comprobar que la sesión sigue activa en las operaciones críticas (RNF-05).

| Campo | Tipo | Regla |
| :--- | :--- | :--- |
| `id` | UUID | Clave primaria generada por la base de datos. |
| `user_id` | UUID | Obligatorio. Clave ajena a `users`. |
| `token_hash` | texto | Obligatorio y único (índice `sessions_token_hash_unique`). Hash del token de sesión; el token en claro solo lo tiene el cliente. |
| `created_at` | fecha y hora con zona | Inicio de la sesión. |
| `expires_at` | fecha y hora con zona | Obligatorio. Fin de validez del token de corta duración. |
| `revoked_at` | fecha y hora con zona | Se rellena al cerrar sesión. Una sesión está activa si es nulo y `expires_at` no ha pasado. |

## Código de recuperación (`password_reset_tokens`)

Códigos de un solo uso para recuperar la contraseña (RF-04, HU13-T02). Las reglas de uso están en el [contrato de la recuperación](api-cuentas.md#datos-de-recuperación).

| Campo | Tipo | Regla |
| :--- | :--- | :--- |
| `id` | UUID | Clave primaria generada por la base de datos. |
| `user_id` | UUID | Obligatorio. Clave ajena a `users` con `ON DELETE CASCADE`: los códigos se borran con el usuario (RNF-06). |
| `token_hash` | texto | Obligatorio y único (índice `password_reset_tokens_token_hash_unique`). SHA-256 del código; el código en claro solo está en el correo (RNF-02). |
| (índice) | — | `password_reset_tokens_one_open_per_user`: único sobre `user_id` cuando `used_at` es nulo. Cada usuario tiene como mucho un código sin usar. |
| `created_at` | fecha y hora con zona | Momento de la solicitud. Sirve para la espera de 60 segundos entre códigos. |
| `expires_at` | fecha y hora con zona | Obligatorio. 30 minutos después de la solicitud. |
| `used_at` | fecha y hora con zona | Se rellena al usar el código o al anularlo una solicitud posterior. Un código vale si es nulo y `expires_at` no ha pasado. |

## Baja de un usuario (HU06)

Política de borrado de HU06-T03 ([#140](https://github.com/candeladavila/AURA/issues/140)) para la baja de la cuenta con [`DELETE /auth/me`](api-cuentas.md#baja-de-la-cuenta-hu06) (RF-05, RNF-06).

**Todo se borra; nada se anonimiza.** Ningún requisito del DGR obliga a conservar datos de un usuario que se ha dado de baja, ni siquiera de forma agregada. Anonimizar mantendría filas sin utilidad para el producto y con riesgo de volver a identificar al usuario, por ejemplo por las fechas de sus sesiones. Por eso, tras la baja no queda en el backend ninguna fila con su `id`, su correo ni su hash.

| Tabla | Qué se hace | Cómo |
| :--- | :--- | :--- |
| `users` | Se borra la fila, con el nombre, el correo y el hash de la contraseña. | `DELETE` de la aplicación (HU06-T01). |
| `sessions` | Se borran todas las sesiones del usuario: abiertas, caducadas y cerradas. | `DELETE` de la aplicación antes que el usuario, porque la clave ajena de `001` no tiene `ON DELETE CASCADE` (HU06-T01). |
| `password_reset_tokens` | Se borran todos los códigos de recuperación, usados o no. | `ON DELETE CASCADE` en la migración de HU13-T02, como fija su [contrato](api-cuentas.md#datos-de-recuperación). |

- **Tablas nuevas.** Toda tabla que guarde datos de un usuario debe referenciar `users (id)` con `ON DELETE CASCADE`. Si no puede, la baja debe borrar sus filas de forma explícita y esta tabla debe recogerlo. Así, cada historia que añade una tabla resuelve en su propia migración qué ocurre con ella en la baja.
- **Sesiones.** Su clave ajena se mantiene sin `ON DELETE CASCADE`: la aplicación las borra antes que al usuario, en la misma transacción.
- **Logs.** Los logs del backend no guardan datos del usuario, solo el método, la ruta y el código de respuesta ([Logs](api-cuentas.md#logs)). No hay nada que borrar en ellos.
- **Atomicidad.** La baja se hace en una transacción con `inTransaction`: se borran las sesiones y después el usuario, y con él, en cascada, el resto de sus datos. Si un paso falla, se deshace todo y no se borra nada (HU06-T03).
- **Datos en el equipo.** Los chats, los mapeos de secretos, el historial, el registro de incidencias de secreto de HU04 y la sesión se guardan en la extensión, no en el backend ([ADR-002](../adr/002-arquitectura-cliente-servidor.md) y [ADR-003](../adr/003-base-de-datos-local.md)). Los borran HU06-T04 y HU06-T05. El registro de incidencias aún no existe: cuando HU04-T02 lo cree, tendrá que añadirlo al borrado local de HU06-T05.
- **Incidencias de secretos (HU04).** Según los ADR-002 y ADR-003, son locales, así que esta política no les afecta. Si HU04-T02 decidiera guardarlas en el backend, tendría que actualizar esos ADR, y su migración debería borrarlas en cascada con el usuario, como pide [#135](https://github.com/candeladavila/AURA/issues/135).


## Crear la base de datos en local

Necesitas Docker con Compose.

```bash
cp backend/.env.example backend/.env   # elige tu propia contraseña local
docker compose -f backend/compose.yaml up -d
```

PostgreSQL aplica las migraciones en orden solo cuando el volumen está vacío; una migración nueva no llega a una base de datos ya creada. Para recrear la base de datos desde cero:

```bash
docker compose -f backend/compose.yaml down -v
docker compose -f backend/compose.yaml up -d
```
