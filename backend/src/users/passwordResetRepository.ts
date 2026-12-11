import type { Queryable } from "./usersRepository";

/** Guarda el hash de un código de recuperación nuevo (HU13-T02). */
export async function createPasswordResetToken(
  db: Queryable,
  userId: string,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await db.query("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [
    userId,
    tokenHash,
    expiresAt,
  ]);
}

/** Anula en el instante `now` los códigos del usuario que no se han usado: solo vale el último. */
export async function cancelPasswordResetTokens(db: Queryable, userId: string, now: Date): Promise<void> {
  await db.query("UPDATE password_reset_tokens SET used_at = $2 WHERE user_id = $1 AND used_at IS NULL", [userId, now]);
}
