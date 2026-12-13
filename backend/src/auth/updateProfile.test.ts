import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import type { IMemoryDb } from "pg-mem";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const ORIGINAL = { id: expect.any(String), firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };

let db: IMemoryDb;
let pool: Pool;
let app: FastifyInstance;
let token: string;
let clock: Date;

const patchMe = (payload: unknown, authorization: string | null = `Bearer ${token}`) =>
  app.inject({
    method: "PATCH",
    url: "/auth/me",
    headers: authorization ? { authorization } : {},
    payload: payload as object,
  });

const login = (email: string) =>
  app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });

const me = () => app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });

beforeEach(async () => {
  ({ db, pool } = createTestDatabase());
  clock = new Date("2026-12-10T10:00:00.000Z");
  app = buildApp({ pool, now: () => clock });
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
  });
  token = (await login("ada@example.com")).json().token;
});

afterEach(async () => {
  await app.close();
});

describe("modificación del nombre y los apellidos (HU08-T03)", () => {
  it("guarda un nombre y unos apellidos válidos y los devuelve actualizados", async () => {
    const response = await patchMe({ firstName: "Augusta", lastName: "Byron" });

    const expected = { id: expect.any(String), firstName: "Augusta", lastName: "Byron", email: "ada@example.com" };
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expected);
    expect((await me()).json()).toEqual(expected);
  });

  it("actualiza la fecha de modificación de la cuenta al guardar", async () => {
    clock = new Date("2026-12-10T10:30:00.000Z");

    await patchMe({ lastName: "Byron" });

    const { rows } = await pool.query("SELECT updated_at FROM users");
    expect(rows[0].updated_at).toEqual(clock);
  });

  it.each([
    ["un nombre vacío", { firstName: "" }, "firstName"],
    ["un nombre solo con espacios", { firstName: "   " }, "firstName"],
    ["unos apellidos de más de 100 caracteres", { lastName: "L".repeat(101) }, "lastName"],
    ["un nombre que no es texto", { firstName: 42 }, "firstName"],
    ["un nombre válido con unos apellidos en blanco", { firstName: "Augusta", lastName: " " }, "lastName"],
  ])("rechaza %s sin cambiar nada", async (_case, payload, field) => {
    const response = await patchMe(payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de la cuenta no son válidos.", field });
    expect((await me()).json()).toEqual(ORIGINAL);
  });

  it("acepta un nombre de exactamente 100 caracteres", async () => {
    const response = await patchMe({ firstName: "A".repeat(100) });

    expect(response.statusCode).toBe(200);
    expect(response.json().firstName).toBe("A".repeat(100));
  });
});

describe("modificación del correo electrónico (HU08-T04)", () => {
  it("guarda un correo válido y libre y lo devuelve actualizado", async () => {
    const response = await patchMe({ email: "ada.byron@example.com" });

    const expected = { ...ORIGINAL, email: "ada.byron@example.com" };
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expected);
    expect((await me()).json()).toEqual(expected);
  });

  it.each([
    ["sin cabecera", null],
    ["con un token inventado", "Bearer token-inventado-que-no-existe"],
  ])("rechaza el cambio de correo %s sin cambiar nada", async (_case, authorization) => {
    const response = await patchMe({ email: "ada.byron@example.com" }, authorization);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "La sesión no es válida." });
    expect((await me()).json()).toEqual(ORIGINAL);
  });
});

describe("validación del formato y la unicidad del correo (HU08-T05)", () => {
  it.each([
    ["un correo vacío", { email: "" }],
    ["un correo sin arroba", { email: "ada.example.com" }],
    ["un correo de más de 254 caracteres", { email: `${"a".repeat(243)}@example.com` }],
    ["un correo que no es texto", { email: 42 }],
    ["un nombre válido con un correo no válido", { firstName: "Augusta", email: "ada@" }],
  ])("rechaza %s sin cambiar nada", async (_case, payload) => {
    const response = await patchMe(payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de la cuenta no son válidos.", field: "email" });
    expect((await me()).json()).toEqual(ORIGINAL);
  });

  it.each([
    ["con las mismas mayúsculas", { email: "grace@example.com" }],
    ["con otras mayúsculas", { email: "Grace@Example.COM" }],
    ["junto con un nombre válido", { firstName: "Augusta", email: "grace@example.com" }],
  ])("rechaza el correo de otra cuenta %s sin cambiar nada", async (_case, payload) => {
    await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { firstName: "Grace", lastName: "Hopper", email: "grace@example.com", password: PASSWORD },
    });

    const response = await patchMe(payload);

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ message: "Ya existe una cuenta con ese correo." });
    expect((await me()).json()).toEqual(ORIGINAL);
  });

  it("guarda el propio correo cambiando solo mayúsculas y minúsculas", async () => {
    const response = await patchMe({ email: "Ada@Example.com" });

    const expected = { ...ORIGINAL, email: "Ada@Example.com" };
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(expected);
    expect((await me()).json()).toEqual(expected);
  });
});

describe("persistencia de los cambios de la cuenta (HU08-T08)", () => {
  it("lee los cambios guardados igual tras reiniciar el backend", async () => {
    const expected = { ...ORIGINAL, firstName: "Augusta", lastName: "Byron", email: "ada.byron@example.com" };
    const saved = await patchMe({ firstName: "Augusta", lastName: "Byron", email: "ada.byron@example.com" });
    expect(saved.json()).toEqual(expected);

    // Reinicio: otra instancia de la API con un pool nuevo sobre la misma base de datos.
    await app.close();
    const { Pool: MemoryPool } = db.adapters.createPg();
    app = buildApp({ pool: new MemoryPool() as Pool, now: () => clock });
    const relogin = await login("ada.byron@example.com");
    token = relogin.json().token;

    expect(relogin.statusCode).toBe(200);
    expect((await me()).json()).toEqual(expected);
  });
});

describe("cuerpo de la modificación de cuenta mal formado (HU08-T03)", () => {
  it.each([
    ["un cuerpo sin ningún campo", {}],
    ["un campo que no es del contrato", { firstName: "Augusta", password: PASSWORD }],
    ["un cuerpo que no es un objeto", ["Augusta"]],
  ])("rechaza %s sin indicar un campo y sin cambiar nada", async (_case, payload) => {
    const response = await patchMe(payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de la cuenta no son válidos." });
    expect((await me()).json()).toEqual(ORIGINAL);
  });
});

describe("modificación del nombre y los apellidos sin sesión válida (HU08-T03)", () => {
  it.each([
    ["sin cabecera", null],
    ["con un token inventado", "Bearer token-inventado-que-no-existe"],
  ])("rechaza la petición %s sin cambiar nada", async (_case, authorization) => {
    const response = await patchMe({ firstName: "Augusta" }, authorization);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "La sesión no es válida." });
    expect((await me()).json()).toEqual(ORIGINAL);
  });

  it("responde 401 antes de validar el cuerpo", async () => {
    const response = await patchMe({ firstName: " " }, null);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ message: "La sesión no es válida." });
  });
});
