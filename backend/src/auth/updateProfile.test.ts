import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";

let pool: Pool;
let app: FastifyInstance;
let token: string;

const patchMe = (payload: unknown, authorization: string | undefined = `Bearer ${token}`) =>
  app.inject({
    method: "PATCH",
    url: "/auth/me",
    headers: authorization ? { authorization } : {},
    payload: payload as object,
  });

const me = () => app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  app = buildApp({ pool, now: () => new Date("2026-12-10T10:00:00.000Z") });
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
  token = login.json().token;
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
});
