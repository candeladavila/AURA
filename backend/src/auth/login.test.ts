import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import argon2 from "argon2";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  vi.restoreAllMocks();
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

describe("credenciales incorrectas (CP-06)", () => {
  it.each([
    ["contraseña incorrecta", { email: "ada@example.com", password: "otra-contraseña-inventada" }],
    ["correo inexistente", { email: "nadie@example.com", password: PASSWORD }],
  ])("con %s responde siempre el mismo 401, comprueba un hash y no abre sesión", async (_case, payload) => {
    const verify = vi.spyOn(argon2, "verify");

    const response = await app.inject({ method: "POST", url: "/auth/login", payload });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "Correo o contraseña incorrectos." });
    expect(verify).toHaveBeenCalledTimes(1);
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM sessions");
    expect(rows[0].total).toBe(0);
  });
});

describe("petición de inicio de sesión mal formada", () => {
  it.each([
    ["email", { password: PASSWORD }],
    ["password", { email: "ada@example.com" }],
    ["email", { email: 42, password: PASSWORD }],
  ])("responde 400 indicando el campo %s y no abre sesión (%j)", async (field, payload) => {
    const response = await app.inject({ method: "POST", url: "/auth/login", payload });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de inicio de sesión no son válidos.", field });
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM sessions");
    expect(rows[0].total).toBe(0);
  });
});

describe("cuerpo que no es un objeto JSON", () => {
  it("responde 400 sin un campo vacío", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { "content-type": "text/plain" },
      payload: "ada@example.com",
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de inicio de sesión no son válidos." });
  });
});

describe("límite de longitud en el inicio de sesión", () => {
  it.each([
    ["email", { email: `${"a".repeat(250)}@example.com`, password: PASSWORD }],
    ["password", { email: "ada@example.com", password: "x".repeat(257) }],
  ])("rechaza un %s demasiado largo con 400 sin comprobar ningún hash", async (field, payload) => {
    const verify = vi.spyOn(argon2, "verify");

    const response = await app.inject({ method: "POST", url: "/auth/login", payload });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de inicio de sesión no son válidos.", field });
    expect(verify).not.toHaveBeenCalled();
  });
});

describe("campo de más en el inicio de sesión", () => {
  it("responde 400 sin indicar un campo y no abre sesión", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "ada@example.com", password: PASSWORD, remember: true },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de inicio de sesión no son válidos." });
  });
});
