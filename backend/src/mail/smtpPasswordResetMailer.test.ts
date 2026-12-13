import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startFakeSmtpServer, type FakeSmtpServer } from "../../test/fakeSmtpServer";
import type { PasswordResetMail } from "./passwordResetMailer";
import { createSmtpPasswordResetMailer } from "./smtpPasswordResetMailer";

// Datos inventados: ningún código ni dirección corresponde a una cuenta real.
const MAIL: PasswordResetMail = {
  to: "ada@example.com",
  firstName: "Ada",
  token: "codigo-inventado-de-recuperacion",
  expiresAt: new Date("2026-12-11T10:30:00.000Z"),
};

let smtp: FakeSmtpServer;

beforeEach(async () => {
  smtp = await startFakeSmtpServer();
});

afterEach(async () => {
  await smtp.close();
});

const mailerFor = (server: FakeSmtpServer) =>
  createSmtpPasswordResetMailer({ host: "127.0.0.1", port: server.port, from: "no-reply@aura.localhost" });

describe("envío del correo de recuperación por SMTP (HU13-T03)", () => {
  it("entrega el código al correo del usuario desde la dirección configurada", async () => {
    await mailerFor(smtp).sendPasswordReset(MAIL);

    expect(smtp.mails).toHaveLength(1);
    expect(smtp.mails[0]?.from).toBe("no-reply@aura.localhost");
    expect(smtp.mails[0]?.to).toEqual(["ada@example.com"]);
    expect(smtp.mails[0]?.text).toContain("codigo-inventado-de-recuperacion");
  });

  it("saluda al usuario, indica la caducidad y pide ignorarlo si no pidió el cambio", async () => {
    await mailerFor(smtp).sendPasswordReset(MAIL);

    const text = smtp.mails[0]?.text ?? "";
    expect(text).toContain("Hola, Ada:");
    expect(text).toContain("El código caduca el 11/12/2026 a las 10:30 (UTC).");
    expect(text).toContain("Si no has pedido cambiar la contraseña, ignora este correo");
  });
});

describe("fallo del envío (HU13-T03)", () => {
  /** Todo lo que un log podría sacar del error: mensaje, pila, propiedades y causa. */
  const everythingIn = (error: unknown) => {
    const err = error as Error & Record<string, unknown>;
    return [String(err), err.stack, JSON.stringify(err), JSON.stringify(Object.entries(err)), String(err.cause)].join("\n");
  };

  it("rechaza sin incluir la dirección ni el código si el servidor no acepta el correo", async () => {
    const rejecting = await startFakeSmtpServer({ rejectRecipients: true });
    try {
      const error = await mailerFor(rejecting).sendPasswordReset(MAIL).then(
        () => undefined,
        (reason: unknown) => reason,
      );

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("PasswordResetMailError");
      expect(everythingIn(error)).not.toContain("ada@example.com");
      expect(everythingIn(error)).not.toContain("codigo-inventado-de-recuperacion");
    } finally {
      await rejecting.close();
    }
  });

  it("rechaza con el código de error del transporte si el servidor no responde", async () => {
    const port = smtp.port;
    await smtp.close();
    smtp = await startFakeSmtpServer();

    const error = await createSmtpPasswordResetMailer({ host: "127.0.0.1", port, from: "no-reply@aura.localhost" })
      .sendPasswordReset(MAIL)
      .then(
        () => undefined,
        (reason: unknown) => reason,
      );

    expect((error as Error).name).toBe("PasswordResetMailError");
    expect((error as { code?: unknown }).code).toBe("ESOCKET");
  });
});
