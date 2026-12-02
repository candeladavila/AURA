import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const NOW = new Date("2026-12-02T10:00:00.000Z");
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

let pool: Pool;
let app: FastifyInstance;

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  app = buildApp({ pool, now: () => NOW });
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
  });
});

afterEach(async () => {
  await app.close();
});

describe("inicio de sesión correcto (CP-05)", () => {
  it("devuelve un token que caduca a los 60 minutos y guarda solo su hash", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "Ada@Example.com", password: PASSWORD },
    });

    expect(response.statusCode).toBe(200);
    const { token, expiresAt } = response.json();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(expiresAt).toBe("2026-12-02T11:00:00.000Z");
    const { rows } = await pool.query("SELECT token_hash, expires_at, revoked_at FROM sessions");
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(sha256(token));
    expect(rows[0].token_hash).not.toContain(token);
    expect(new Date(rows[0].expires_at).toISOString()).toBe(expiresAt);
    expect(rows[0].revoked_at).toBeNull();
  });
});
