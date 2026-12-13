import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

/**
 * Pruebas de integración de la baja de la cuenta en el backend (HU06-T06): la API completa sobre la base de datos
 * creada con las migraciones. Comprueban los criterios de HU06 que dependen del backend.
 */

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const START = new Date("2026-12-12T10:00:00.000Z");
const INVALID_SESSION = { message: "La sesión no es válida." };

let pool: Pool;
let app: FastifyInstance;
let clock: Date;

async function register(email: string): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Inventado", lastName: "Inventado", email, password: PASSWORD },
  });
  return response.json().id;
}

const login = (email: string, password = PASSWORD) =>
  app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });

async function token(email: string): Promise<string> {
  return (await login(email)).json().token;
}

const deleteAccount = (bearer: string | undefined, currentPassword = PASSWORD) =>
  app.inject({
    method: "DELETE",
    url: "/auth/me",
    headers: bearer === undefined ? {} : { authorization: `Bearer ${bearer}` },
    payload: { currentPassword },
  });

/**
 * Filas que quedan de un usuario en cualquier tabla: la suya en `users` y las de toda tabla con una columna
 * `user_id`. Así, una tabla nueva que olvide borrarse con el usuario hace fallar la prueba (política de HU06-T03).
 */
async function rowsOf(userId: string): Promise<Record<string, number>> {
  const { rows: tables } = await pool.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.columns WHERE column_name = 'user_id'",
  );
  const counts: Record<string, number> = {};
  const users = await pool.query("SELECT id FROM users WHERE id = $1", [userId]);
  counts["users"] = users.rows.length;
  for (const { table_name: table } of tables) {
    const { rows } = await pool.query(`SELECT user_id FROM ${table} WHERE user_id = $1`, [userId]);
    counts[table] = rows.length;
  }
  return counts;
}

const nothingLeft = (counts: Record<string, number>) => Object.values(counts).every((count) => count === 0);

let adaId: string;
let graceId: string;

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  clock = START;
  app = buildApp({ pool, now: () => clock });
  adaId = await register("ada@example.com");
  graceId = await register("grace@example.com");
});

afterEach(async () => {
  await app.close();
});

describe("baja completa en el backend (HU06-T06)", () => {
  it("borra el usuario y todos sus datos, sin dejar filas huérfanas, y no toca otras cuentas", async () => {
    const bearer = await token("ada@example.com");
    const closed = await token("ada@example.com");
    await app.inject({ method: "POST", url: "/auth/logout", headers: { authorization: `Bearer ${closed}` } });
    await token("ada@example.com");
    await token("grace@example.com");
    expect(nothingLeft(await rowsOf(adaId))).toBe(false);

    const response = await deleteAccount(bearer);

    expect(response.statusCode).toBe(204);
    expect(nothingLeft(await rowsOf(adaId))).toBe(true);
    // Solo las filas que tiene la otra cuenta: una tabla nueva con `user_id` no debe romper la comprobación.
    expect(await rowsOf(graceId)).toMatchObject({ users: 1, sessions: 1 });
  });

  it("después de la baja, las credenciales responden como un usuario inexistente", async () => {
    await deleteAccount(await token("ada@example.com"));

    const deleted = await login("ada@example.com");
    const unknown = await login("nadie@example.com");

    expect(deleted.statusCode).toBe(401);
    expect(deleted.json()).toEqual(unknown.json());
  });

  it("después de la baja, ningún token anterior sirve para ninguna operación con sesión", async () => {
    const tokens = [await token("ada@example.com"), await token("ada@example.com")];
    await deleteAccount(tokens[0]);

    for (const bearer of tokens) {
      const headers = { authorization: `Bearer ${bearer}` };
      const responses = [
        await app.inject({ method: "GET", url: "/auth/me", headers }),
        await app.inject({ method: "PATCH", url: "/auth/me", headers, payload: { firstName: "Otro" } }),
        await app.inject({ method: "POST", url: "/auth/logout", headers }),
        await deleteAccount(bearer),
      ];
      for (const response of responses) {
        expect(response.statusCode).toBe(401);
        expect(response.json()).toEqual(INVALID_SESSION);
      }
    }
  });
});

describe("baja rechazada sin borrar nada (HU06-T06)", () => {
  it.each([
    ["sin cabecera", async () => undefined],
    ["con un token inventado", async () => "token-inventado-que-no-existe"],
    [
      "con un token caducado",
      async () => {
        const bearer = await token("ada@example.com");
        clock = new Date(START.getTime() + 60 * 60_000 + 1);
        return bearer;
      },
    ],
    [
      "con un token cerrado",
      async () => {
        const bearer = await token("ada@example.com");
        await app.inject({ method: "POST", url: "/auth/logout", headers: { authorization: `Bearer ${bearer}` } });
        return bearer;
      },
    ],
  ])("sin una sesión válida (%s) responde 401", async (_case, bearerFor) => {
    await token("ada@example.com");
    const bearer = await bearerFor();
    const before = await rowsOf(adaId);

    const response = await deleteAccount(bearer);

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual(INVALID_SESSION);
    expect(await rowsOf(adaId)).toEqual(before);
  });

  it("con la contraseña actual incorrecta responde 403, conserva la sesión y permite repetir la baja", async () => {
    const bearer = await token("ada@example.com");
    const before = await rowsOf(adaId);

    const rejected = await deleteAccount(bearer, "otra-contraseña-inventada");

    expect(rejected.statusCode).toBe(403);
    expect(await rowsOf(adaId)).toEqual(before);
    expect((await deleteAccount(bearer)).statusCode).toBe(204);
    expect(nothingLeft(await rowsOf(adaId))).toBe(true);
  });
});
