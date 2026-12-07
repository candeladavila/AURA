import { randomBytes } from "node:crypto";
import argon2 from "argon2";

/** Calcula el hash argon2id de la contraseña (ADR-002). */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

/** Comprueba la contraseña contra su hash argon2id. */
export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return argon2.verify(passwordHash, password);
}

let dummyHash: Promise<string> | undefined;

/**
 * Comprueba la contraseña contra un hash de relleno. Se usa cuando el correo no existe,
 * para que el tiempo de respuesta no revele qué correos están registrados.
 */
export async function verifyAgainstDummyHash(password: string): Promise<false> {
  dummyHash ??= hashPassword(randomBytes(32).toString("base64url"));
  await argon2.verify(await dummyHash, password);
  return false;
}
