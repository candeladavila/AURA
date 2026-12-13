import type { Queryable } from "./usersRepository";

/** Guarda el hash de un código de recuperación nuevo, pedido en `createdAt` (HU13-T02). */
export async function createPasswordResetToken(
  db: Queryable,
  userId: string,
  tokenHash: string,
  createdAt: Date,
  expiresAt: Date,
): Promise<void> {
  await db.query(
    "INSERT INTO password_reset_tokens (user_id, token_hash, created_at, expires_at) VALUES ($1, $2, $3, $4)",
    [userId, tokenHash, createdAt, expiresAt],
  );
}

/** Si el usuario tiene un código sin usar pedido después de `since`. */
export async function hasRecentPasswordResetToken(db: Queryable, userId: string, since: Date): Promise<boolean> {
  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL AND created_at > $2",
    [userId, since],
  );
  return rows.length > 0;
}

/** Anula en el instante `now` los códigos del usuario que no se han usado: solo vale el último. */
export async function cancelPasswordResetTokens(db: Queryable, userId: string, now: Date): Promise<void> {
  await db.query("UPDATE password_reset_tokens SET used_at = $2 WHERE user_id = $1 AND used_at IS NULL", [userId, now]);
}

/**
 * Marca como usado el código si existe, no se ha usado ni anulado y no ha caducado en `now`, y devuelve
 * su usuario. Lo hace en una sola sentencia: dos peticiones con el mismo código no pueden usarlo dos veces.
 */
export async function claimPasswordResetToken(db: Queryable, tokenHash: string, now: Date): Promise<string | undefined> {
  const { rows } = await db.query<{ user_id: string }>(
    `UPDATE password_reset_tokens SET used_at = $2
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2
     RETURNING user_id`,
    [tokenHash, now],
  );
  return rows[0]?.user_id;
}

/** Si el código existe, no se ha usado ni anulado y no ha caducado en `now`. Consulta barata, sin bloquear nada. */
export async function isPasswordResetTokenValid(db: Queryable, tokenHash: string, now: Date): Promise<boolean> {
  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2",
    [tokenHash, now],
  );
  return rows.length > 0;
}
