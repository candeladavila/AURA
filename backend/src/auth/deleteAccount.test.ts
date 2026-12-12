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

const deleteAccount = (token: string | undefined, payload: unknown = { currentPassword: PASSWORD }) =>
  app.inject({
    method: "DELETE",
    url: "/auth/me",
    headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
    payload: payload as object,
  });

/** Correos de los usuarios que quedan y número de sesiones, para comprobar que no se ha borrado nada. */
async function remaining(): Promise<{ users: string[]; sessions: number }> {
  const users = await pool.query("SELECT email FROM users ORDER BY email");
  const sessions = await pool.query("SELECT count(*)::int AS total FROM sessions");
  return { users: users.rows.map((row) => row.email), sessions: sessions.rows[0].total };
}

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

describe("confirmación de la identidad antes de la baja (HU06-T02)", () => {
  it("rechaza con 403 una contraseña actual incorrecta y no borra nada", async () => {
    const token = await login("ada@example.com");

    const response = await deleteAccount(token, { currentPassword: "otra-contraseña-inventada" });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ message: "La contraseña actual no es correcta." });
    expect(await remaining()).toEqual({ users: ["ada@example.com", "grace@example.com"], sessions: 1 });
  });

  it.each([
    ["un token inventado", "token-inventado-que-no-existe"],
    ["sin cabecera", undefined],
  ])("sin una sesión válida (%s) responde 401 y no borra nada", async (_case, token) => {
    await login("ada@example.com");

    const response = await deleteAccount(token);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "La sesión no es válida." });
    expect(await remaining()).toEqual({ users: ["ada@example.com", "grace@example.com"], sessions: 1 });
  });
});

describe("datos de la baja no válidos (HU06-T02)", () => {
  const INVALID = "Los datos de la baja no son válidos.";

  it.each([
    ["sin contraseña actual", {}],
    ["con una contraseña que no es texto", { currentPassword: 12345678901234 }],
    ["con una contraseña de más de 256 caracteres", { currentPassword: "a".repeat(257) }],
  ])("responde 400 %s y no borra nada", async (_case, payload) => {
    const token = await login("ada@example.com");

    const response = await deleteAccount(token, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID, field: "currentPassword" });
    expect(await remaining()).toEqual({ users: ["ada@example.com", "grace@example.com"], sessions: 1 });
  });

  it.each([
    ["con un campo de más", { currentPassword: PASSWORD, email: "ada@example.com" }],
    ["con un cuerpo que no es un objeto", [PASSWORD]],
  ])("responde 400 sin campo %s y no borra nada", async (_case, payload) => {
    const token = await login("ada@example.com");

    const response = await deleteAccount(token, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID });
    expect(await remaining()).toEqual({ users: ["ada@example.com", "grace@example.com"], sessions: 1 });
  });

  it("sin sesión responde 401 aunque el cuerpo no sea válido", async () => {
    const response = await deleteAccount(undefined, {});

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "La sesión no es válida." });
  });
});
