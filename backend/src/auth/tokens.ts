import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;

/** Genera un token de sesión aleatorio. Solo lo conoce el cliente. */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** Hash del token que se guarda en la base de datos (sessions.token_hash). */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Token de una cabecera `Authorization: Bearer <token>`, o cadena vacía si no la hay. */
export function bearerToken(authorization: string | undefined): string {
  return authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
}
