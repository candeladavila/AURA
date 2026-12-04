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

const logout = (authorization?: string) =>
  app.inject({ method: "POST", url: "/auth/logout", headers: authorization ? { authorization } : {} });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  clock = new Date("2026-12-02T10:00:00.000Z");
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

describe("cierre de sesión (CP-07)", () => {
  it("revoca la sesión y rechaza volver a usar el mismo token", async () => {
    const token = await login();
    clock = new Date("2026-12-02T10:30:00.000Z");

    const first = await logout(`Bearer ${token}`);
    const second = await logout(`Bearer ${token}`);

    expect(first.statusCode).toBe(204);
    const { rows } = await pool.query("SELECT revoked_at FROM sessions");
    expect(new Date(rows[0].revoked_at).toISOString()).toBe("2026-12-02T10:30:00.000Z");
    expect(second.statusCode).toBe(401);
    expect(second.json()).toEqual(INVALID_SESSION);
  });
});

describe("tokens no válidos al cerrar sesión (CP-08)", () => {
  it("rechaza un token caducado", async () => {
    const token = await login();
    clock = new Date("2026-12-02T11:00:00.001Z");

    const response = await logout(`Bearer ${token}`);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(INVALID_SESSION);
  });

  it.each([
    ["un token inventado", "Bearer token-inventado-que-no-existe"],
    ["otro esquema de autorización", "Basic dXN1YXJpbzpjbGF2ZQ=="],
    ["la cabecera vacía", undefined],
  ])("rechaza %s", async (_case, authorization) => {
    await login();

    const response = await logout(authorization);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(INVALID_SESSION);
    const { rows } = await pool.query("SELECT revoked_at FROM sessions");
    expect(rows[0].revoked_at).toBeNull();
  });
});
