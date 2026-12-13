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

/**
 * Fallo del envío sin el mensaje original: los errores SMTP suelen repetir la dirección del
 * destinatario. Solo conserva el código del transporte (por ejemplo, `ESOCKET`) para el log (RNF-02).
 */
export class PasswordResetMailError extends Error {
  override readonly name = "PasswordResetMailError";
  readonly code: string | undefined;

  constructor(code: unknown) {
    super("No se pudo enviar el correo de recuperación.");
    // Solo códigos con forma de constante: nunca texto libre del servidor.
    this.code = typeof code === "string" && /^[A-Z][A-Z0-9_]*$/.test(code) ? code : undefined;
  }
}

/** Envía el correo de recuperación por SMTP (ADR-013). */
export function createSmtpPasswordResetMailer({ host, port, from }: SmtpMailConfig): PasswordResetMailer {
  const transport = createTransport({ host, port, secure: false });
  return {
    async sendPasswordReset(mail) {
      try {
        await transport.sendMail({ from, to: mail.to, subject: SUBJECT, text: passwordResetText(mail) });
      } catch (error: unknown) {
        throw new PasswordResetMailError((error as { code?: unknown } | null)?.code);
      }
    },
  };
}
