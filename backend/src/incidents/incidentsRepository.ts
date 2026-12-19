import type { Queryable } from "../users/usersRepository";
import type { CredentialType } from "./credentialTypes";

export interface SecretIncident {
  id: string;
  credentialType: CredentialType;
  detectedAt: Date;
}

export interface IncidentRange { from: string; to: string }

export async function listSecretIncidents(
  db: Queryable, userId: string, range?: IncidentRange,
): Promise<Pick<SecretIncident, "credentialType" | "detectedAt">[]> {
  const { rows } = await db.query<{ credential_type: CredentialType; detected_at: Date }>(
    `SELECT credential_type, detected_at FROM secret_incidents WHERE user_id = $1
     ${range ? "AND detected_at >= $2 AND detected_at < $3" : ""}
     ORDER BY detected_at DESC, id DESC`,
    range ? [userId, range.from, range.to] : [userId],
  );
  return rows.map(({ credential_type, detected_at }) => ({
    credentialType: credential_type, detectedAt: new Date(detected_at),
  }));
}

/** Guarda una incidencia del usuario: solo el tipo de credencial y la fecha y hora, nunca el valor (RNF-01). */
export async function createSecretIncident(
  db: Queryable,
  userId: string,
  credentialType: CredentialType,
  detectedAt: Date,
): Promise<SecretIncident> {
  const { rows } = await db.query<{ id: string; credential_type: CredentialType; detected_at: Date }>(
    `INSERT INTO secret_incidents (user_id, credential_type, detected_at) VALUES ($1, $2, $3)
     RETURNING id, credential_type, detected_at`,
    [userId, credentialType, detectedAt],
  );
  const [row] = rows;
  if (!row) throw new Error("No se pudo guardar la incidencia.");
  return { id: row.id, credentialType: row.credential_type, detectedAt: new Date(row.detected_at) };
}
