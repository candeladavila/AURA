/**
 * Política de contraseñas de AURA (RNF-04): la complejidad se exige por longitud.
 * Se define solo aquí y la usan el registro, el cambio de contraseña (HU08-T07)
 * y la recuperación (HU13-T02), para que las tres apliquen la misma regla.
 */
export const MIN_PASSWORD_LENGTH = 12;
/** También limita lo que procesa argon2: evita, por ejemplo, una contraseña de casi 1 MB. */
export const MAX_PASSWORD_LENGTH = 256;

/** Esquema JSON de una contraseña nueva, para los esquemas de las rutas. */
export const newPasswordSchema = {
  type: "string",
  minLength: MIN_PASSWORD_LENGTH,
  maxLength: MAX_PASSWORD_LENGTH,
} as const;
