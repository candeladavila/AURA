import { join } from "node:path";
import { Writable } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";
import { CREDENTIAL_TYPES } from "./credentialTypes";

// Datos inventados: ni la contraseña ni el «secreto» corresponden a nada real.
const PASSWORD = "contraseña-inventada-segura";
const FAKE_SECRET = "ghp_inventado0000000000000000000000000000";
const NOW = new Date("2026-12-14T10:30:00.000Z");
const DETECTED_AT = "2026-12-14T10:29:59.000Z";
const INVALID = "Los datos de la incidencia no son válidos.";

/** Catálogo de detección de la extensión: la fuente de los tipos de credencial (contrato de HU04-T01). */
const CATALOG = join(__dirname, "..", "..", "..", "src", "masking", "secret-patterns.ts");

let pool: Pool;
let app: FastifyInstance;
let logs: string;
let catalogTypes: string[];

beforeAll(async () => {
  const { SECRET_PATTERNS } = (await import(CATALOG)) as { SECRET_PATTERNS: readonly { id: string }[] };
  catalogTypes = [...SECRET_PATTERNS.map(({ id }) => id), "known-secret"];
});

async function register(email: string): Promise<void> {
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Ada", lastName: "Inventada", email, password: PASSWORD },
  });
}

async function login(email: string): Promise<string> {
  const response = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASSWORD } });
  return response.json().token;
}

const sendIncident = (token: string | undefined, payload: unknown) =>
  app.inject({
    method: "POST",
    url: "/incidents",
    headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
    payload: payload as object,
  });

/** Incidencias guardadas con el correo de su usuario, para comprobar qué se guarda y qué no. */
async function storedIncidents(): Promise<{ email: string; credential_type: string; detected_at: Date }[]> {
  const { rows } = await pool.query(
    `SELECT u.email, i.credential_type, i.detected_at
     FROM secret_incidents i JOIN users u ON u.id = i.user_id
     ORDER BY i.detected_at, i.credential_type`,
  );
  return rows;
}

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  logs = "";
  const logStream = new Writable({
    write(chunk, _encoding, done) {
      logs += chunk.toString();
      done();
    },
  });
  app = buildApp({ pool, now: () => NOW, logStream });
  await register("ada@example.com");
  await register("grace@example.com");
});

afterEach(async () => {
  await app.close();
});

describe("recepción de incidencias de secretos (HU04-T02)", () => {
  it("guarda una incidencia válida con la fecha y hora, el usuario de la sesión y el tipo de credencial", async () => {
    const token = await login("ada@example.com");

    const response = await sendIncident(token, { credentialType: "github-token", detectedAt: DETECTED_AT });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ id: expect.any(String), credentialType: "github-token", detectedAt: DETECTED_AT });
    expect(await storedIncidents()).toEqual([
      { email: "ada@example.com", credential_type: "github-token", detected_at: new Date(DETECTED_AT) },
    ]);
  });

  it("acepta cada tipo de credencial del catálogo de detección de la extensión", async () => {
    const token = await login("ada@example.com");

    for (const credentialType of catalogTypes) {
      const response = await sendIncident(token, { credentialType, detectedAt: DETECTED_AT });
      expect(response.statusCode, credentialType).toBe(201);
    }
    expect((await storedIncidents()).map(({ credential_type }) => credential_type).sort()).toEqual(
      [...catalogTypes].sort(),
    );
  });

  it("admite exactamente los tipos del catálogo de detección, ni uno más ni uno menos", () => {
    expect([...CREDENTIAL_TYPES].sort()).toEqual([...catalogTypes].sort());
  });

  it("sin sesión activa responde 401 y no guarda nada, aunque el cuerpo no sea válido", async () => {
    const token = await login("ada@example.com");
    await app.inject({ method: "POST", url: "/auth/logout", headers: { authorization: `Bearer ${token}` } });

    for (const [sessionToken, payload] of [
      [undefined, { credentialType: "github-token", detectedAt: DETECTED_AT }],
      ["token-inventado", { credentialType: "github-token", detectedAt: DETECTED_AT }],
      [token, { credentialType: "github-token", detectedAt: DETECTED_AT }],
      [undefined, { credentialType: FAKE_SECRET }],
    ] as const) {
      const response = await sendIncident(sessionToken, payload);
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({ message: "La sesión no es válida." });
    }
    expect(await storedIncidents()).toEqual([]);
  });

  it.each([
    ["un tipo que no es del catálogo", { credentialType: FAKE_SECRET, detectedAt: DETECTED_AT }, "credentialType"],
    ["un tipo que no es texto", { credentialType: 7, detectedAt: DETECTED_AT }, "credentialType"],
    ["sin tipo", { detectedAt: DETECTED_AT }, "credentialType"],
    ["sin fecha", { credentialType: "github-token" }, "detectedAt"],
    ["una fecha sin formato date-time", { credentialType: "github-token", detectedAt: "14/12/2026" }, "detectedAt"],
    ["una fecha sin zona horaria", { credentialType: "github-token", detectedAt: "2026-12-14T10:29:59" }, "detectedAt"],
    ["una fecha futura", { credentialType: "github-token", detectedAt: "2026-12-14T10:30:01.000Z" }, "detectedAt"],
  ])("rechaza con 400 %s, sin guardar nada", async (_caso, payload, field) => {
    const token = await login("ada@example.com");

    const response = await sendIncident(token, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID, field });
    expect(await storedIncidents()).toEqual([]);
  });

  it.each([
    ["un campo de más", { credentialType: "github-token", detectedAt: DETECTED_AT, value: FAKE_SECRET }],
    ["un cuerpo que no es un objeto", [FAKE_SECRET]],
  ])("rechaza con 400 sin field %s, sin guardar nada", async (_caso, payload) => {
    const token = await login("ada@example.com");

    const response = await sendIncident(token, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID });
    expect(await storedIncidents()).toEqual([]);
  });

  it("no guarda ni registra en los logs el valor de un secreto, ni lo repite en la respuesta", async () => {
    const token = await login("ada@example.com");

    const responses = [
      await sendIncident(token, { credentialType: FAKE_SECRET, detectedAt: DETECTED_AT }),
      await sendIncident(token, { credentialType: "github-token", detectedAt: DETECTED_AT, marker: FAKE_SECRET }),
      await sendIncident(token, { credentialType: "github-token", detectedAt: DETECTED_AT }),
    ];

    expect(responses.map(({ statusCode }) => statusCode)).toEqual([400, 400, 201]);
    expect(responses.map(({ body }) => body).join("")).not.toContain(FAKE_SECRET);
    expect(logs).toContain("/incidents");
    expect(logs).not.toContain(FAKE_SECRET);
    expect(JSON.stringify(await pool.query("SELECT * FROM secret_incidents"))).not.toContain(FAKE_SECRET);
  });

  it("al dar de baja la cuenta, borra sus incidencias y conserva las de los demás usuarios", async () => {
    const ada = await login("ada@example.com");
    const grace = await login("grace@example.com");
    await sendIncident(ada, { credentialType: "github-token", detectedAt: DETECTED_AT });
    await sendIncident(ada, { credentialType: "jwt", detectedAt: DETECTED_AT });
    await sendIncident(grace, { credentialType: "openai-api-key", detectedAt: DETECTED_AT });

    const deletion = await app.inject({
      method: "DELETE",
      url: "/auth/me",
      headers: { authorization: `Bearer ${ada}` },
      payload: { currentPassword: PASSWORD },
    });

    expect(deletion.statusCode).toBe(204);
    expect(await storedIncidents()).toEqual([
      { email: "grace@example.com", credential_type: "openai-api-key", detected_at: new Date(DETECTED_AT) },
    ]);
    const { rows } = await pool.query("SELECT count(*)::int AS total FROM secret_incidents");
    expect(rows[0].total).toBe(1);
  });
});

describe("consulta de incidencias de secretos (HU04-T03)", () => {
  const list = (token?: string, params = "") => app.inject({
    method: "GET", url: "/incidents" + params,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

  it("devuelve solo metadatos de la cuenta autenticada, de más reciente a más antigua", async () => {
    const ada = await login("ada@example.com");
    const grace = await login("grace@example.com");
    expect((await list(grace)).json()).toEqual({ incidents: [] });
    const earlier = { credentialType: "jwt", detectedAt: "2026-12-13T23:00:00.000Z" };
    const latest = { credentialType: "github-token", detectedAt: DETECTED_AT };
    await sendIncident(ada, earlier);
    await sendIncident(ada, latest);
    await sendIncident(grace, { credentialType: "known-secret", detectedAt: DETECTED_AT });

    const response = await list(ada);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toEqual({ incidents: [latest, earlier] });
  });

  it("acepta el inicio del intervalo y excluye su fin", async () => {
    const token = await login("ada@example.com");
    const from = "2026-12-13T23:00:00.000Z";
    const to = "2026-12-14T09:00:00.000Z";
    const inside = { credentialType: "jwt", detectedAt: from };
    await sendIncident(token, { credentialType: "github-token", detectedAt: to });
    await sendIncident(token, { credentialType: "jwt", detectedAt: "2026-12-13T22:59:59.999Z" });
    await sendIncident(token, inside);
    const response = await list(token, "?" + new URLSearchParams({ from, to }));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ incidents: [inside] });
  });

  it("comprueba la sesión y rechaza filtros inválidos sin repetir su valor", async () => {
    expect((await list(undefined, "?from=" + FAKE_SECRET)).statusCode).toBe(401);
    const token = await login("ada@example.com");
    const response = await list(token, "?from=" + FAKE_SECRET);
    expect(response.statusCode).toBe(400);
    expect(response.body).not.toContain(FAKE_SECRET);
    expect(logs).not.toContain(FAKE_SECRET);
    const day = "2026-12-14T00:00:00.000Z";
    expect((await list(token, "?" + new URLSearchParams({ from: day, to: day }))).statusCode).toBe(400);
    expect((await list(token, "?" + new URLSearchParams({ from: day }))).statusCode).toBe(400);
    expect((await list(token, "?userId=otro-usuario")).statusCode).toBe(400);
  });
});
