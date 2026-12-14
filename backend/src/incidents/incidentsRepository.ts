import type { Queryable } from "../users/usersRepository";
import type { CredentialType } from "./credentialTypes";

export interface SecretIncident {
  id: string;
  credentialType: CredentialType;
  detectedAt: Date;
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
