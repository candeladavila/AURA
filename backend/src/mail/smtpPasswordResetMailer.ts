import { createTransport } from "nodemailer";
import type { PasswordResetMail, PasswordResetMailer } from "./passwordResetMailer";

/** Servidor SMTP al que se envía el correo de recuperación (ADR-013). */
export interface SmtpMailConfig {
  host: string;
  port: number;
  /** Dirección del remitente. */
  from: string;
}

const SUBJECT = "Recupera tu contraseña de AURA";

/** Fecha y hora de caducidad en UTC, por ejemplo «11/12/2026 a las 10:30». */
function formatExpiry(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
  return `${day} a las ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

/** Texto del correo: el código, su caducidad y el aviso. Nunca lleva la contraseña. */
function passwordResetText({ firstName, token, expiresAt }: PasswordResetMail): string {
  return [
    `Hola, ${firstName}:`,
    "",
    "Has pedido restablecer la contraseña de tu cuenta de AURA. Copia este código en VS Code, en el comando «AURA: Recuperar contraseña»:",
    "",
    token,
    "",
    `El código caduca el ${formatExpiry(expiresAt)} (UTC). Solo puede usarse una vez.`,
    "",
    "Si no has pedido cambiar la contraseña, ignora este correo: tu contraseña no cambiará.",
  ].join("\n");
}

/** Envía el correo de recuperación por SMTP (ADR-013). */
export function createSmtpPasswordResetMailer({ host, port, from }: SmtpMailConfig): PasswordResetMailer {
  const transport = createTransport({ host, port, secure: false });
  return {
    async sendPasswordReset(mail) {
      await transport.sendMail({ from, to: mail.to, subject: SUBJECT, text: passwordResetText(mail) });
    },
  };
}
