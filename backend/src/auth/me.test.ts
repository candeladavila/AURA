import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const INVALID_SESSION = { message: "La sesión no es válida." };

let pool: Pool;
let app: FastifyInstance;
let clock: Date;

async function login(): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/auth/login",
    payload: { email: "ada@example.com", password: PASSWORD },
  });
  return response.json().token;
}

const me = (authorization?: string) =>
  app.inject({ method: "GET", url: "/auth/me", headers: authorization ? { authorization } : {} });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  clock = new Date("2026-12-04T10:00:00.000Z");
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

describe("usuario de la sesión activa (CP-02)", () => {
  it("devuelve el usuario de la sesión sin la contraseña ni el hash", async () => {
    const token = await login();

    const response = await me(`Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id: expect.any(String),
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
    });
  });
});

describe("operación protegida sin sesión válida (CP-03)", () => {
  it("rechaza un token caducado", async () => {
    const token = await login();
    clock = new Date("2026-12-04T11:00:00.001Z");

    const response = await me(`Bearer ${token}`);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(INVALID_SESSION);
  });

  it("rechaza un token revocado al cerrar sesión", async () => {
    const token = await login();
    await app.inject({ method: "POST", url: "/auth/logout", headers: { authorization: `Bearer ${token}` } });

    const response = await me(`Bearer ${token}`);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(INVALID_SESSION);
  });

  it.each([
    ["un token inventado", "Bearer token-inventado-que-no-existe"],
    ["otro esquema de autorización", "Basic dXN1YXJpbzpjbGF2ZQ=="],
    ["sin cabecera", undefined],
  ])("rechaza %s", async (_case, authorization) => {
    await login();

    const response = await me(authorization);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(INVALID_SESSION);
  });
});
