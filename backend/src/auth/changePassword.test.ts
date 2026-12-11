import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const NEW_PASSWORD = "otra-contraseña-inventada";

let pool: Pool;
let app: FastifyInstance;
let clock: Date;

async function login(password = PASSWORD) {
  return app.inject({ method: "POST", url: "/auth/login", payload: { email: "ada@example.com", password } });
}

async function sessionToken(): Promise<string> {
  return (await login()).json().token;
}

const changePassword = (token: string, payload: unknown) =>
  app.inject({
    method: "PUT",
    url: "/auth/me/password",
    headers: { authorization: `Bearer ${token}` },
    payload: payload as Record<string, unknown>,
  });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  clock = new Date("2026-12-11T10:00:00.000Z");
  app = buildApp({ pool, now: () => clock });
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
  });
});

afterEach(async () => {
  await app.close();
});

describe("cambio de contraseña (HU08-T06)", () => {
  it("responde 204 y después solo se inicia sesión con la contraseña nueva (CP-01)", async () => {
    const token = await sessionToken();

    const response = await changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect((await login(NEW_PASSWORD)).statusCode).toBe(200);
    expect((await login(PASSWORD)).statusCode).toBe(401);
  });

  it("guarda el hash argon2id de la contraseña nueva, nunca la contraseña en claro (CP-02)", async () => {
    const token = await sessionToken();
    const storedHash = async () =>
      (await pool.query<{ password_hash: string }>("SELECT password_hash FROM users")).rows[0]!.password_hash;
    const before = await storedHash();

    await changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    const after = await storedHash();
    expect(after).not.toBe(before);
    expect(after).toMatch(/^\$argon2id\$/);
    expect(after).not.toContain(NEW_PASSWORD);
  });

  it.each([
    ["sin cabecera", undefined],
    ["con un token que no existe", "Bearer token-inventado"],
  ])("responde 401 %s antes de validar el cuerpo y no cambia nada (CP-05)", async (_case, authorization) => {
    const response = await app.inject({
      method: "PUT",
      url: "/auth/me/password",
      headers: authorization ? { authorization } : {},
      payload: { newPassword: 123 },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "La sesión no es válida." });
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });
});
