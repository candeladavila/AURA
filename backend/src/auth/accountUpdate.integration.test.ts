import { Writable } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

/**
 * Pruebas de integración de la modificación de la cuenta en el backend (HU08-T10): la API completa sobre la base de
 * datos creada con las migraciones, con los logs activados. Comprueban los criterios de HU08 que dependen del backend
 * y que ninguna contraseña aparece en las respuestas ni en los logs.
 */

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const NEW_PASSWORD = "otra-contraseña-inventada";
const WRONG_PASSWORD = "contraseña-equivocada-inventada";
const SHORT_PASSWORD = "corta-11-ch";
const ADA = { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };
const INVALID_SESSION = { message: "La sesión no es válida." };

let pool: Pool;
let app: FastifyInstance;
let logs: string;
/** Cuerpos y cabeceras de todas las respuestas de la prueba, para buscar en ellos las contraseñas. */
let responses: string[];

function captureLogs(): Writable {
  return new Writable({
    write(chunk, _encoding, done) {
      logs += chunk.toString();
      done();
    },
  });
}

/** Crea la API sobre la base de datos de la prueba, registrando cada respuesta. */
function startApp(): FastifyInstance {
  const instance = buildApp({ pool, logStream: captureLogs() });
  instance.addHook("onSend", async (_request, reply, payload) => {
    responses.push(JSON.stringify(reply.getHeaders()), String(payload ?? ""));
    return payload;
  });
  return instance;
}

const bearer = (token: string | undefined) => (token === undefined ? {} : { authorization: `Bearer ${token}` });

const login = (email: string, password: string) =>
  app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });

async function token(email = ADA.email, password = PASSWORD): Promise<string> {
  return (await login(email, password)).json().token;
}

const me = (session: string) => app.inject({ method: "GET", url: "/auth/me", headers: bearer(session) });

const patchMe = (session: string | undefined, payload: object) =>
  app.inject({ method: "PATCH", url: "/auth/me", headers: bearer(session), payload });

const changePassword = (session: string | undefined, currentPassword: string, newPassword: string) =>
  app.inject({ method: "PUT", url: "/auth/me/password", headers: bearer(session), payload: { currentPassword, newPassword } });

/** Datos guardados de un usuario, leídos directamente de la base de datos. */
async function stored(email: string) {
  const { rows } = await pool.query(
    "SELECT first_name, last_name, email, password_hash FROM users WHERE lower(email) = lower($1)",
    [email],
  );
  return rows[0];
}

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  logs = "";
  responses = [];
  app = startApp();
  for (const user of [ADA, { firstName: "Grace", lastName: "Hopper", email: "grace@example.com" }]) {
    await app.inject({ method: "POST", url: "/auth/register", payload: { ...user, password: PASSWORD } });
  }
});

afterEach(async () => {
  await app.close();
});

describe("modificación de los datos de la cuenta (HU08-T10)", () => {
  it("modifica nombre, apellidos y correo, y los cambios se conservan al reiniciar la API", async () => {
    const session = await token();
    const changes = { firstName: "Augusta", lastName: "Byron", email: "augusta.byron@example.com" };

    const response = await patchMe(session, changes);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ id: expect.any(String), ...changes });
    await app.close();
    app = startApp();
    expect((await me(session)).json()).toEqual(response.json());
    expect((await login(changes.email, PASSWORD)).statusCode).toBe(200);
    expect((await login(ADA.email, PASSWORD)).statusCode).toBe(401);
  });

  it("modifica solo los datos enviados y conserva los demás", async () => {
    const session = await token();

    await patchMe(session, { lastName: "Byron" });

    expect((await me(session)).json()).toEqual({ id: expect.any(String), ...ADA, lastName: "Byron" });
  });

  it.each([
    ["sin arroba", "ada.example.com"],
    ["sin dominio", "ada@"],
    ["con espacios", "ada byron@example.com"],
    ["de más de 254 caracteres", `${"a".repeat(243)}@example.com`],
  ])("rechaza un correo %s con 400 y no aplica ningún cambio", async (_case, email) => {
    const session = await token();
    const before = await stored(ADA.email);

    const response = await patchMe(session, { firstName: "Augusta", email });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de la cuenta no son válidos.", field: "email" });
    expect(await stored(ADA.email)).toEqual(before);
  });

  it.each([
    ["igual", "grace@example.com"],
    ["con otras mayúsculas", "Grace@Example.COM"],
  ])("rechaza con 409 el correo de otra cuenta escrito %s y no aplica ningún cambio", async (_case, email) => {
    const session = await token();
    const before = await stored(ADA.email);

    const response = await patchMe(session, { firstName: "Augusta", email });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ message: "Ya existe una cuenta con ese correo." });
    expect(await stored(ADA.email)).toEqual(before);
    expect((await stored("grace@example.com")).first_name).toBe("Grace");
  });

  it.each([
    ["un nombre en blanco", { firstName: "   " }, "firstName"],
    ["unos apellidos vacíos", { lastName: "" }, "lastName"],
    ["unos apellidos de más de 100 caracteres", { lastName: "L".repeat(101) }, "lastName"],
  ])("rechaza con 400 %s aunque el correo sea válido, sin aplicar nada", async (_case, invalid, field) => {
    const session = await token();
    const before = await stored(ADA.email);

    const response = await patchMe(session, { ...invalid, email: "augusta.byron@example.com" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de la cuenta no son válidos.", field });
    expect(await stored(ADA.email)).toEqual(before);
  });

  it("permite guardar el propio correo cambiando solo mayúsculas, porque no es de otra cuenta", async () => {
    const session = await token();

    const response = await patchMe(session, { email: "Ada@Example.com" });

    expect(response.statusCode).toBe(200);
    expect((await me(session)).json()).toMatchObject({ email: "Ada@Example.com" });
  });

  it("no permite cambiar la contraseña por PATCH /auth/me", async () => {
    const session = await token();
    const before = await stored(ADA.email);

    const response = await patchMe(session, { password: NEW_PASSWORD });

    expect(response.statusCode).toBe(400);
    expect(await stored(ADA.email)).toEqual(before);
  });
});

describe("cambio de la contraseña (HU08-T10)", () => {
  it("con la contraseña actual correcta, la cambia, mantiene la sesión y cierra las demás", async () => {
    const other = await token();
    const session = await token();

    const response = await changePassword(session, PASSWORD, NEW_PASSWORD);

    expect(response.statusCode).toBe(204);
    expect((await login(ADA.email, NEW_PASSWORD)).statusCode).toBe(200);
    expect((await login(ADA.email, PASSWORD)).statusCode).toBe(401);
    expect((await me(session)).statusCode).toBe(200);
    expect((await me(other)).json()).toEqual(INVALID_SESSION);
  });

  it("guarda la contraseña nueva como hash argon2id, nunca en texto plano", async () => {
    await changePassword(await token(), PASSWORD, NEW_PASSWORD);

    const { password_hash: hash } = await stored(ADA.email);
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(NEW_PASSWORD);
  });

  it("con la contraseña actual incorrecta responde 403, no cambia nada y la sesión sigue valiendo", async () => {
    const other = await token();
    const session = await token();
    const before = await stored(ADA.email);

    const response = await changePassword(session, WRONG_PASSWORD, NEW_PASSWORD);

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ message: "La contraseña actual no es correcta." });
    expect(await stored(ADA.email)).toEqual(before);
    expect((await me(session)).statusCode).toBe(200);
    expect((await me(other)).statusCode).toBe(200);
  });

  it.each([
    ["de 11 caracteres", SHORT_PASSWORD],
    ["vacía", ""],
    ["de 257 caracteres", "x".repeat(257)],
  ])("rechaza con 400 una contraseña nueva %s y no cambia nada", async (_case, newPassword) => {
    const session = await token();
    const before = await stored(ADA.email);

    const response = await changePassword(session, PASSWORD, newPassword);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos del cambio de contraseña no son válidos.", field: "newPassword" });
    expect(await stored(ADA.email)).toEqual(before);
  });

  it("acepta una contraseña nueva de exactamente 12 caracteres, el mínimo de la política", async () => {
    const twelve = "doce-caract.";

    expect((await changePassword(await token(), PASSWORD, twelve)).statusCode).toBe(204);
    expect((await login(ADA.email, twelve)).statusCode).toBe(200);
  });
});

describe("modificación sin una sesión válida (HU08-T10)", () => {
  it.each([
    ["sin cabecera", async () => undefined],
    ["con un token inventado", async () => "token-inventado-que-no-existe"],
    [
      "con un token cerrado",
      async () => {
        const session = await token();
        await app.inject({ method: "POST", url: "/auth/logout", headers: bearer(session) });
        return session;
      },
    ],
  ])("%s responde 401 a los dos cambios y no aplica ninguno", async (_case, sessionFor) => {
    const session = await sessionFor();
    const before = await stored(ADA.email);

    const rejected = [
      await patchMe(session, { firstName: "Augusta" }),
      await changePassword(session, PASSWORD, NEW_PASSWORD),
    ];

    for (const response of rejected) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual(INVALID_SESSION);
    }
    expect(await stored(ADA.email)).toEqual(before);
  });
});

describe("las contraseñas no aparecen en respuestas ni logs (HU08-T10, RNF-11)", () => {
  it("ni en los casos de éxito ni en los de error de toda la modificación de la cuenta", async () => {
    const session = await token();
    await me(session);
    await patchMe(session, { firstName: "Augusta", email: "augusta.byron@example.com" });
    await patchMe(session, { email: "grace@example.com" });
    await patchMe(session, { email: "no-es-un-correo" });
    await patchMe(session, { password: NEW_PASSWORD });
    await changePassword(session, WRONG_PASSWORD, NEW_PASSWORD);
    await changePassword(session, PASSWORD, SHORT_PASSWORD);
    await changePassword(undefined, PASSWORD, NEW_PASSWORD);
    await changePassword(session, PASSWORD, NEW_PASSWORD);

    expect(logs).toContain('"url":"/auth/me/password"');
    expect(logs).toContain('"statusCode":403');
    const written = [logs, ...responses].join("\n");
    for (const secret of [PASSWORD, NEW_PASSWORD, WRONG_PASSWORD, SHORT_PASSWORD, "argon2", "password_hash"]) {
      expect(written).not.toContain(secret);
    }
    // El token solo puede ir en la respuesta del inicio de sesión, nunca en los logs.
    expect(logs).not.toContain(session);
  });
});
