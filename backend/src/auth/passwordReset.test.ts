import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";
import type { PasswordResetMail, PasswordResetMailer } from "../mail/passwordResetMailer";

// Datos inventados: ninguna contraseña ni código corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";

let pool: Pool;
let app: FastifyInstance;
let clock: Date;
let mails: PasswordResetMail[];

/** Envío simulado que guarda los correos en lugar de enviarlos (contrato de HU13-T03). */
const recordingMailer: PasswordResetMailer = {
  async sendPasswordReset(mail) {
    mails.push(mail);
  },
};

const requestReset = (payload: unknown) =>
  app.inject({ method: "POST", url: "/auth/password-reset/request", payload: payload as Record<string, unknown> });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  clock = new Date("2026-12-11T10:00:00.000Z");
  mails = [];
  app = buildApp({ pool, now: () => clock, mailer: recordingMailer });
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
  });
});

afterEach(async () => {
  await app.close();
});

describe("rutas de recuperación según la configuración del envío (C-10)", () => {
  it("con un envío configurado, las rutas de recuperación existen", async () => {
    const request = await requestReset({ email: "ada@example.com" });
    const confirm = await app.inject({ method: "POST", url: "/auth/password-reset/confirm", payload: {} });

    expect(request.statusCode).not.toBe(404);
    expect(confirm.statusCode).not.toBe(404);
  });

  it("sin envío configurado, las rutas de recuperación no existen", async () => {
    await app.close();
    app = buildApp({ pool, now: () => clock });

    const request = await requestReset({ email: "ada@example.com" });
    const confirm = await app.inject({ method: "POST", url: "/auth/password-reset/confirm", payload: {} });

    expect(request.statusCode).toBe(404);
    expect(confirm.statusCode).toBe(404);
  });
});
