import { Writable } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../test/testDatabase";
import { buildApp } from "./app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const LEAKED_DETAIL = "Key (password_hash)=($argon2id$v=19$m=65536,t=3,p=4$inventado) already exists.";

let pool: Pool;
let app: FastifyInstance;
let logs: string;

function captureLogs(): Writable {
  logs = "";
  return new Writable({
    write(chunk, _encoding, done) {
      logs += chunk.toString();
      done();
    },
  });
}

beforeEach(() => {
  ({ pool } = createTestDatabase());
  app = buildApp({ pool, logStream: captureLogs() });
});

afterEach(async () => {
  await app.close();
});

describe("logs sin datos sensibles (CP-09)", () => {
  it("registra método, ruta y código, pero nunca la contraseña, el token ni el hash", async () => {
    await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
    });
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "ada@example.com", password: PASSWORD },
    });
    const { token } = login.json();
    await app.inject({ method: "POST", url: "/auth/logout", headers: { authorization: `Bearer ${token}` } });

    expect(logs).toContain('"method":"POST"');
    expect(logs).toContain('"url":"/auth/login"');
    expect(logs).toContain('"statusCode":204');
    for (const secret of [PASSWORD, token, "argon2id", "authorization", "Bearer"]) {
      expect(logs).not.toContain(secret);
    }
  });

  it("si falla la base de datos, responde un error fijo y no registra el detalle de PostgreSQL", async () => {
    const failure = Object.assign(new Error("insert failed"), { code: "XX000", detail: LEAKED_DETAIL });
    pool.query = (() => Promise.reject(failure)) as unknown as Pool["query"];

    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ message: "Se ha producido un error interno." });
    expect(logs).toContain('"statusCode":500');
    for (const secret of [PASSWORD, LEAKED_DETAIL, "argon2id", "insert failed"]) {
      expect(logs).not.toContain(secret);
      expect(response.body).not.toContain(secret);
    }
  });
});

describe("peticiones mal formadas", () => {
  it.each([
    ["un JSON roto", "{", 400],
    ["un cuerpo JSON vacío", "", 400],
    ["un cuerpo de más de 1 MB", JSON.stringify({ email: "a".repeat(1_100_000), password: PASSWORD }), 413],
  ])("responde %s con un error del cliente y no lo registra como error interno", async (_case, payload, status) => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { "content-type": "application/json" },
      payload,
    });

    expect(response.statusCode).toBe(status);
    expect(response.json()).toEqual({ message: "La petición no es válida." });
    expect(logs).not.toContain("Error interno");
    expect(logs).toContain(`"statusCode":${status}`);
  });
});

describe("ruta registrada sin la consulta", () => {
  it.each([
    ["una ruta conocida", "/auth/login?token=valor-inventado-en-la-url", '"url":"/auth/login"', 400],
    ["una ruta desconocida", "/no-existe/valor-inventado-en-la-url?token=valor-inventado-en-la-url", '"url":"(ruta desconocida)"', 404],
  ])("con %s registra método, patrón de ruta y código, pero no la URL recibida", async (_case, url, loggedUrl, status) => {
    await app.inject({ method: "POST", url, payload: {} });

    expect(logs).toContain('"method":"POST"');
    expect(logs).toContain(loggedUrl);
    expect(logs).toContain(`"statusCode":${status}`);
    expect(logs).not.toContain("valor-inventado-en-la-url");
  });
});
