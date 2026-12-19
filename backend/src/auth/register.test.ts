import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const validUser = { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD };

let pool: Pool;
let app: FastifyInstance;

beforeEach(() => {
  ({ pool } = createTestDatabase());
  app = buildApp({ pool });
});

afterEach(async () => {
  await app.close();
});

describe("registro (CP-01, CP-04)", () => {
  it("crea el usuario con un registro válido y lo devuelve sin la contraseña ni el hash", async () => {
    const response = await app.inject({ method: "POST", url: "/auth/register", payload: validUser });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      id: expect.any(String),
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
    });
    const { rows } = await pool.query("SELECT first_name, last_name, email FROM users");
    expect(rows).toEqual([{ first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" }]);
  });

  it("guarda la contraseña como hash argon2id, nunca en claro", async () => {
    await app.inject({ method: "POST", url: "/auth/register", payload: validUser });

    const { rows } = await pool.query("SELECT password_hash FROM users");
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(rows[0].password_hash).not.toContain(PASSWORD);
  });
});

describe("correo repetido (CP-02)", () => {
  it("responde 409 con un mensaje fijo y no crea otro usuario, aunque cambien las mayúsculas", async () => {
    await app.inject({ method: "POST", url: "/auth/register", payload: validUser });

    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { ...validUser, email: "Ada@Example.com" },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ message: "Ya existe una cuenta con ese correo." });
    expect(response.body).not.toContain("argon2id");
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM users");
    expect(rows[0].total).toBe(1);
  });
});

describe("datos de registro no válidos (CP-03)", () => {
  it.each([
    ["firstName", { firstName: undefined }],
    ["firstName", { firstName: "   " }],
    ["lastName", { lastName: "" }],
    ["email", { email: "no-es-un-correo" }],
    ["password", { password: "corta" }],
    ["password", { password: undefined }],
  ])("responde 400 indicando el campo %s y no crea nada (%j)", async (field, change) => {
    const response = await app.inject({ method: "POST", url: "/auth/register", payload: { ...validUser, ...change } });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de registro no son válidos.", field });
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM users");
    expect(rows[0].total).toBe(0);
  });
});

describe("límite de longitud en el registro", () => {
  it.each([
    ["firstName", { firstName: "A".repeat(101) }],
    ["lastName", { lastName: "L".repeat(101) }],
    ["email", { email: `${"a".repeat(250)}@example.com` }],
    ["password", { password: "x".repeat(257) }],
  ])("rechaza un %s demasiado largo con 400 y no crea nada", async (field, change) => {
    const response = await app.inject({ method: "POST", url: "/auth/register", payload: { ...validUser, ...change } });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de registro no son válidos.", field });
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM users");
    expect(rows[0].total).toBe(0);
  });
});

describe("campo de más en el registro", () => {
  it("responde 400 sin indicar un campo y no crea el usuario", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { ...validUser, role: "admin" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de registro no son válidos." });
    const retry = await app.inject({ method: "POST", url: "/auth/register", payload: validUser });
    expect(retry.statusCode).toBe(201);
  });
});
