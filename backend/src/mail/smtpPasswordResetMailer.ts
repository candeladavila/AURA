import type { PasswordResetMailer } from "./passwordResetMailer";

/** Servidor SMTP al que se envía el correo de recuperación (ADR-013). */
export interface SmtpMailConfig {
  host: string;
  port: number;
  /** Dirección del remitente. */
  from: string;
}

export function createSmtpPasswordResetMailer(_config: SmtpMailConfig): PasswordResetMailer {
  return {
    async sendPasswordReset() {
      throw new Error("Sin implementar");
    },
  };
}
