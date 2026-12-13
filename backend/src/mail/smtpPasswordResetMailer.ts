import { createTransport } from "nodemailer";
import type { PasswordResetMailer } from "./passwordResetMailer";

/** Servidor SMTP al que se envía el correo de recuperación (ADR-013). */
export interface SmtpMailConfig {
  host: string;
  port: number;
  /** Dirección del remitente. */
  from: string;
}

/** Envía el correo de recuperación por SMTP (ADR-013). */
export function createSmtpPasswordResetMailer({ host, port, from }: SmtpMailConfig): PasswordResetMailer {
  const transport = createTransport({ host, port, secure: false });
  return {
    async sendPasswordReset(mail) {
      await transport.sendMail({ from, to: mail.to, subject: "Recupera tu contraseña de AURA", text: mail.token });
    },
  };
}
