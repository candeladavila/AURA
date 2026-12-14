-- HU04-T02: incidencias de secretos interceptados (RF-14, ADR-014, contrato en docs/backend/api-cuentas.md).

CREATE TABLE secret_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Se borran con el usuario, sin dejar datos huérfanos (HU06, RNF-06).
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- Solo el tipo del catálogo de detección: nunca el valor del secreto, el marcador ni el prompt (RNF-01).
    credential_type TEXT NOT NULL,
    detected_at TIMESTAMPTZ NOT NULL
);

-- Las incidencias se devuelven por usuario y fecha (HU04-T03).
CREATE INDEX secret_incidents_by_user ON secret_incidents (user_id, detected_at);
