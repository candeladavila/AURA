/** Correo de recuperación de contraseña (contrato en docs/backend/api-cuentas.md, HU13). */
export interface PasswordResetMail {
  /** Dirección del usuario, tal como está guardada. */
  to: string;
  /** Nombre del usuario, para el saludo. */
  firstName: string;
  /** Código en claro. Solo existe aquí y en el correo. */
  token: string;
  /** Fin de validez del código. */
  expiresAt: Date;
}

/**
 * Envío del correo de recuperación (ADR-013). La implementación no escribe en logs
 * ni el código ni la dirección de correo (RNF-02).
 */
export interface PasswordResetMailer {
  /** Envía el correo con el código. Rechaza la promesa si no se pudo enviar. */
  sendPasswordReset(mail: PasswordResetMail): Promise<void>;
}
