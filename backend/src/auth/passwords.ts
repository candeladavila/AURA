import argon2 from "argon2";

/** Calcula el hash argon2id de la contraseña (ADR-002). */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

/** Comprueba la contraseña contra su hash argon2id. */
export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return argon2.verify(passwordHash, password);
}
