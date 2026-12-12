import { Writable } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";
import { hashToken } from "./tokens";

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

  it("cierra las demás sesiones abiertas, mantiene la de la petición y no toca las cerradas ni las caducadas (CP-03)", async () => {
    clock = new Date("2026-12-11T08:00:00.000Z");
    const expired = await sessionToken();
    clock = new Date("2026-12-11T09:30:00.000Z");
    const closed = await sessionToken();
    await app.inject({ method: "POST", url: "/auth/logout", headers: { authorization: `Bearer ${closed}` } });
    const other = await sessionToken();
    const current = await sessionToken();
    clock = new Date("2026-12-11T10:00:00.000Z");

    await changePassword(current, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    const revokedAt = async (token: string) =>
      (await pool.query<{ revoked_at: Date | null }>("SELECT revoked_at FROM sessions WHERE token_hash = $1", [
        hashToken(token),
      ])).rows[0]!.revoked_at;
    expect(await revokedAt(current)).toBeNull();
    expect(await revokedAt(other)).toEqual(clock);
    expect(await revokedAt(closed)).toEqual(new Date("2026-12-11T09:30:00.000Z"));
    expect(await revokedAt(expired)).toBeNull();
    const me = (token: string) =>
      app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });
    expect((await me(current)).statusCode).toBe(200);
    expect((await me(other)).statusCode).toBe(401);
  });

  it("actualiza la fecha de modificación del usuario con la hora del cambio (CP-04)", async () => {
    const token = await sessionToken();
    clock = new Date("2026-12-11T10:30:00.000Z");

    await changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    const { rows } = await pool.query<{ updated_at: Date }>("SELECT updated_at FROM users");
    expect(rows[0]!.updated_at).toEqual(clock);
  });

  describe("en una sola transacción (CP-07)", () => {
    /** Pool que registra las sentencias y, si se pide, simula un fallo al cerrar las demás sesiones. */
    function recordingPool(real: Pool, statements: string[], failOnRevoke: boolean): Pool {
      let released = 0;
      const run = (target: Pick<Pool, "query">) => async (text: string, values?: unknown[]) => {
        statements.push(text.split(" ")[0] === "UPDATE" ? text.split(" ").slice(0, 2).join(" ") : text);
        if (failOnRevoke && text.startsWith("UPDATE sessions") && text.includes("id <>")) throw new Error("fallo simulado");
        return target.query(text, values);
      };
      return {
        query: run(real),
        connect: async () => {
          const client = await real.connect();
          return { query: run(client), release: () => { released += 1; client.release(); } };
        },
        get released() { return released; },
      } as unknown as Pool;
    }

    async function changeWith(failOnRevoke: boolean) {
      const statements: string[] = [];
      const recording = recordingPool(pool, statements, failOnRevoke);
      await app.close();
      app = buildApp({ pool: recording, now: () => clock });
      const token = await sessionToken();
      statements.length = 0;
      const response = await changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
      return { response, statements, released: (recording as unknown as { released: number }).released };
    }

    it("guarda la contraseña y cierra las sesiones entre BEGIN y COMMIT", async () => {
      const { response, statements, released } = await changeWith(false);

      expect(response.statusCode).toBe(204);
      expect(statements.filter((text) => !text.startsWith("SELECT"))).toEqual([
        "BEGIN", "UPDATE users", "UPDATE sessions", "COMMIT",
      ]);
      expect(released).toBe(1);
    });

    it("si falla un paso, deshace con ROLLBACK, nunca confirma y responde 500", async () => {
      const { response, statements, released } = await changeWith(true);

      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({ message: "Se ha producido un error interno." });
      expect(statements).toContain("ROLLBACK");
      expect(statements).not.toContain("COMMIT");
      expect(released).toBe(1);
    });
  });

  it("no incluye la contraseña ni el hash en las respuestas ni en los logs (CP-06)", async () => {
    let logs = "";
    await app.close();
    app = buildApp({
      pool,
      now: () => clock,
      logStream: new Writable({ write(chunk, _encoding, done) { logs += chunk.toString(); done(); } }),
    });
    const token = await sessionToken();

    const responses = [
      await changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }),
      await changePassword(token, { currentPassword: NEW_PASSWORD, newPassword: 12345 }),
    ];

    const { rows } = await pool.query<{ password_hash: string }>("SELECT password_hash FROM users");
    const sensitive = [PASSWORD, NEW_PASSWORD, rows[0]!.password_hash];
    expect(logs).toContain("/auth/me/password");
    for (const value of sensitive) {
      expect(logs).not.toContain(value);
      for (const response of responses) expect(response.body).not.toContain(value);
    }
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

describe("contraseña actual y política de la nueva (HU08-T07)", () => {
  it("con la contraseña actual incorrecta responde 403 y no cambia nada (CP-08)", async () => {
    const other = await sessionToken();
    const token = await sessionToken();
    const before = (await pool.query("SELECT password_hash, updated_at FROM users")).rows[0];
    clock = new Date("2026-12-11T10:30:00.000Z");

    const response = await changePassword(token, { currentPassword: "contraseña-equivocada", newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ message: "La contraseña actual no es correcta." });
    expect((await pool.query("SELECT password_hash, updated_at FROM users")).rows[0]).toEqual(before);
    expect((await login(PASSWORD)).statusCode).toBe(200);
    expect((await login(NEW_PASSWORD)).statusCode).toBe(401);
    const me = await app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${other}` } });
    expect(me.statusCode).toBe(200);
  });

  const INVALID = "Los datos del cambio de contraseña no son válidos.";

  it.each([
    ["de 11 caracteres", "a".repeat(11)],
    ["de 257 caracteres", "a".repeat(257)],
  ])("rechaza una contraseña nueva %s con 400 y no cambia nada (CP-09)", async (_case, newPassword) => {
    const token = await sessionToken();

    const response = await changePassword(token, { currentPassword: PASSWORD, newPassword });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID, field: "newPassword" });
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });

  it.each([
    ["de 12 caracteres", "b".repeat(12)],
    ["de 256 caracteres", "b".repeat(256)],
  ])("acepta una contraseña nueva %s (CP-09)", async (_case, newPassword) => {
    const token = await sessionToken();

    const response = await changePassword(token, { currentPassword: PASSWORD, newPassword });

    expect(response.statusCode).toBe(204);
    expect((await login(newPassword)).statusCode).toBe(200);
  });

  it.each([
    ["sin la contraseña actual", { newPassword: NEW_PASSWORD }, "currentPassword"],
    ["sin la contraseña nueva", { currentPassword: PASSWORD }, "newPassword"],
    ["con la contraseña actual que no es texto", { currentPassword: 1234, newPassword: NEW_PASSWORD }, "currentPassword"],
    ["con la contraseña actual de 257 caracteres", { currentPassword: "a".repeat(257), newPassword: NEW_PASSWORD }, "currentPassword"],
  ])("responde 400 %s e indica el campo (CP-10)", async (_case, payload, field) => {
    const token = await sessionToken();

    const response = await changePassword(token, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID, field });
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });

  it("con un campo de más responde 400 sin field y no cambia nada (CP-10)", async () => {
    const token = await sessionToken();

    const response = await changePassword(token, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, email: "otra@example.com" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID });
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });

  it("con un cuerpo no válido responde 400 antes de comprobar la contraseña actual (CP-11)", async () => {
    const token = await sessionToken();

    const response = await changePassword(token, { currentPassword: "contraseña-equivocada", newPassword: "corta" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID, field: "newPassword" });
  });

  it("con dos cambios simultáneos desde dos sesiones solo se aplica uno (revisión de la #193)", async () => {
    const first = await sessionToken();
    const second = await sessionToken();

    const responses = await Promise.all([
      changePassword(first, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }),
      changePassword(second, { currentPassword: PASSWORD, newPassword: "tercera-contraseña-inventada" }),
    ]);

    const statuses = responses.map((response) => response.statusCode);
    expect(statuses.filter((status) => status === 204)).toHaveLength(1);
    expect([401, 403]).toContain(statuses.find((status) => status !== 204));
    const accepted = [NEW_PASSWORD, "tercera-contraseña-inventada"];
    const logins = await Promise.all(accepted.map(async (password) => (await login(password)).statusCode));
    expect(logins.filter((status) => status === 200)).toHaveLength(1);
  });
});
