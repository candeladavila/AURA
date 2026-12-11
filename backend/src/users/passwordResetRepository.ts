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
