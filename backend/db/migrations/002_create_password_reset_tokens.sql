-- HU13-T02: códigos de recuperación de contraseña (RF-04, contrato en docs/backend/api-cuentas.md).

CREATE TABLE password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Se borran con el usuario, sin dejar datos huérfanos (HU06, RNF-06).
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Solo el SHA-256 del código: el código en claro solo existe en el correo (RNF-02).
    token_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    -- Se rellena al usar el código o al anularlo una solicitud posterior.
    used_at TIMESTAMPTZ
);

-- Los códigos se buscan por su hash: único e indexado.
CREATE UNIQUE INDEX password_reset_tokens_token_hash_unique ON password_reset_tokens (token_hash);

-- Como mucho un código sin usar por usuario: aunque lleguen dos solicitudes a la vez, la base de datos
-- rechaza el segundo código y solo vale uno (revisión de la #207).
CREATE UNIQUE INDEX password_reset_tokens_one_open_per_user ON password_reset_tokens (user_id) WHERE used_at IS NULL;
