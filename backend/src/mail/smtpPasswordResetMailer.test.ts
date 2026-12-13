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
});
