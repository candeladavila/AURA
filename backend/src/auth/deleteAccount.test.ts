import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";

let pool: Pool;
let app: FastifyInstance;

async function register(firstName: string, email: string): Promise<void> {
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName, lastName: "Inventado", email, password: PASSWORD },
  });
}

async function login(email: string): Promise<string> {
  const response = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  return response.json().token;
}

const deleteAccount = (token: string) =>
  app.inject({ method: "DELETE", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  app = buildApp({ pool, now: () => new Date("2026-12-12T10:00:00.000Z") });
  await register("Ada", "ada@example.com");
  await register("Grace", "grace@example.com");
});

afterEach(async () => {
  await app.close();
});

describe("solicitud de baja de la cuenta (HU06-T01)", () => {
  it("borra el usuario de la sesión y sus sesiones, y deja intactas las demás cuentas", async () => {
    const token = await login("ada@example.com");
    await login("ada@example.com");
    await login("grace@example.com");

    const response = await deleteAccount(token);

    expect(response.statusCode).toBe(204);
    const users = await pool.query("SELECT email FROM users");
    expect(users.rows.map((row) => row.email)).toEqual(["grace@example.com"]);
    const sessions = await pool.query("SELECT u.email FROM sessions s JOIN users u ON u.id = s.user_id");
    expect(sessions.rows.map((row) => row.email)).toEqual(["grace@example.com"]);
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM sessions");
    expect(rows[0].total).toBe(1);
  });
});
