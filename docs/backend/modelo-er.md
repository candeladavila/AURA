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
| `created_at` | fecha y hora con zona | Momento de la solicitud. |
| `expires_at` | fecha y hora con zona | Obligatorio. 30 minutos después de la solicitud. |
| `used_at` | fecha y hora con zona | Se rellena al usar el código o al anularlo una solicitud posterior. Un código vale si es nulo y `expires_at` no ha pasado. |

## Pendiente en otras historias

- Qué ocurre con las sesiones al dar de baja al usuario (RF-05, RNF-06) se decide en HU06. Hasta entonces la clave ajena impide borrar un usuario que tenga sesiones.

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
