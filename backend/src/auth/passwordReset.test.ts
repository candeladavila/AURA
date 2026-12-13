import { Writable } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDatabase } from "../../test/testDatabase";
import { buildApp } from "../app";
import { hashToken } from "./tokens";
import type { PasswordResetMail, PasswordResetMailer } from "../mail/passwordResetMailer";
import { hashPassword } from "./passwords";

// hashPassword real, envuelto para contar cuántas veces se calcula un hash argon2.
vi.mock("./passwords", async (importOriginal) => {
  const original = await importOriginal<typeof import("./passwords")>();
  return { ...original, hashPassword: vi.fn(original.hashPassword) };
});

// Datos inventados: ninguna contraseña ni código corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const REQUESTED = { message: "Si el correo está registrado, recibirás un código para restablecer la contraseña." };

let pool: Pool;
let app: FastifyInstance;
let clock: Date;
let mails: PasswordResetMail[];

/** Envío simulado que guarda los correos en lugar de enviarlos (contrato de HU13-T03). */
const recordingMailer: PasswordResetMailer = {
  async sendPasswordReset(mail) {
    mails.push(mail);
  },
};

/** Deja terminar el trabajo en segundo plano de la solicitud antes de comprobar que no se envió nada. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const requestReset = (payload: unknown) =>
  app.inject({ method: "POST", url: "/auth/password-reset/request", payload: payload as Record<string, unknown> });

beforeEach(async () => {
  ({ pool } = createTestDatabase());
  clock = new Date("2026-12-11T10:00:00.000Z");
  mails = [];
  app = buildApp({ pool, now: () => clock, mailer: recordingMailer });
  await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD },
  });
});

afterEach(async () => {
  await app.close();
});

describe("rutas de recuperación según la configuración del envío (C-10)", () => {
  it("con un envío configurado, las rutas de recuperación existen", async () => {
    const request = await requestReset({ email: "ada@example.com" });
    const confirm = await app.inject({ method: "POST", url: "/auth/password-reset/confirm", payload: {} });

    expect(request.statusCode).not.toBe(404);
    expect(confirm.statusCode).not.toBe(404);
  });

  it("sin envío configurado, las rutas de recuperación no existen", async () => {
    await app.close();
    app = buildApp({ pool, now: () => clock });

    const request = await requestReset({ email: "ada@example.com" });
    const confirm = await app.inject({ method: "POST", url: "/auth/password-reset/confirm", payload: {} });

    expect(request.statusCode).toBe(404);
    expect(confirm.statusCode).toBe(404);
  });
});

describe("solicitud de un código (POST /auth/password-reset/request)", () => {
  const storedCodes = async () =>
    (await pool.query<{ token_hash: string; expires_at: Date; used_at: Date | null }>(
      "SELECT token_hash, expires_at, used_at FROM password_reset_tokens",
    )).rows;

  it("con un correo registrado responde 202 y envía un código del que solo guarda el hash (R-01)", async () => {
    const response = await requestReset({ email: "ada@example.com" });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual(REQUESTED);
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    const [mail] = mails;
    expect(mail).toEqual({
      to: "ada@example.com",
      firstName: "Ada",
      token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      expiresAt: new Date("2026-12-11T10:30:00.000Z"),
    });
    expect(await storedCodes()).toEqual([
      { token_hash: hashToken(mail!.token), expires_at: new Date("2026-12-11T10:30:00.000Z"), used_at: null },
    ]);
  });

  it("con un correo no registrado responde lo mismo, sin enviar ni guardar nada (R-02)", async () => {
    const response = await requestReset({ email: "nadie@example.com" });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual(REQUESTED);
    await settle();
    expect(mails).toEqual([]);
    expect(await storedCodes()).toEqual([]);
  });

  it("compara el correo sin distinguir mayúsculas (R-03)", async () => {
    const response = await requestReset({ email: "ADA@Example.com" });

    expect(response.statusCode).toBe(202);
    await vi.waitFor(() => expect(mails.map(({ to }) => to)).toEqual(["ada@example.com"]));
  });

  it.each([
    ["sin correo", {}, { field: "email" }],
    ["con un correo que no es texto", { email: 42 }, { field: "email" }],
    ["con un correo sin formato válido", { email: "no-es-un-correo" }, { field: "email" }],
    ["con un correo de más de 254 caracteres", { email: `${"a".repeat(250)}@example.com` }, { field: "email" }],
    ["con un campo de más", { email: "ada@example.com", password: PASSWORD }, {}],
  ])("responde 400 %s, sin enviar nada (R-04)", async (_case, payload, field) => {
    const response = await requestReset(payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: "Los datos de recuperación no son válidos.", ...field });
    await settle();
    expect(mails).toEqual([]);
  });

  it("una solicitud nueva anula los códigos anteriores sin usar (R-05)", async () => {
    await requestReset({ email: "ada@example.com" });
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    clock = new Date("2026-12-11T10:05:00.000Z");

    await requestReset({ email: "ada@example.com" });
    await vi.waitFor(() => expect(mails).toHaveLength(2));

    const [first, second] = mails;
    const usedAt = async (token: string) =>
      (await pool.query<{ used_at: Date | null }>("SELECT used_at FROM password_reset_tokens WHERE token_hash = $1", [
        hashToken(token),
      ])).rows[0]!.used_at;
    expect(await usedAt(first!.token)).toEqual(clock);
    expect(await usedAt(second!.token)).toBeNull();
  });

  it("dos solicitudes simultáneas no dejan dos códigos válidos (revisión de la #207)", async () => {
    await Promise.all([requestReset({ email: "ada@example.com" }), requestReset({ email: "ada@example.com" })]);
    await vi.waitFor(() => expect(mails.length).toBeGreaterThan(0));
    await settle();

    const valid = (await storedCodes()).filter(({ used_at }) => used_at === null);
    expect(valid).toHaveLength(1);
    expect(valid[0]!.token_hash).toBe(hashToken(mails.at(-1)!.token));
  });

  it("no emite otro código si el usuario pidió uno hace menos de 60 segundos (revisión de la #207)", async () => {
    await requestReset({ email: "ada@example.com" });
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    clock = new Date("2026-12-11T10:00:59.000Z");

    const response = await requestReset({ email: "ada@example.com" });
    await settle();

    expect(response.json()).toEqual(REQUESTED);
    expect(mails).toHaveLength(1);
    const valid = (await storedCodes()).filter(({ used_at }) => used_at === null);
    expect(valid.map(({ token_hash }) => token_hash)).toEqual([hashToken(mails[0]!.token)]);
  });

  it("a partir de 60 segundos emite un código nuevo (revisión de la #207)", async () => {
    await requestReset({ email: "ada@example.com" });
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    clock = new Date("2026-12-11T10:01:00.000Z");

    await requestReset({ email: "ada@example.com" });

    await vi.waitFor(() => expect(mails).toHaveLength(2));
  });

  it("si dos solicitudes simultáneas chocan, la que pierde no se registra como error (revisión de la #207)", async () => {
    let logs = "";
    await app.close();
    app = buildApp({
      pool,
      now: () => clock,
      mailer: recordingMailer,
      logStream: new Writable({ write(chunk, _encoding, done) { logs += chunk.toString(); done(); } }),
    });

    await Promise.all([requestReset({ email: "ada@example.com" }), requestReset({ email: "ada@example.com" })]);
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    await settle();

    expect(logs).not.toContain("No se pudo enviar el correo de recuperación");
    expect(logs).not.toContain("23505");
  });

  it("si el envío falla, responde 202 y el log solo registra el tipo de error (R-06)", async () => {
    let logs = "";
    let sentToken = "";
    await app.close();
    app = buildApp({
      pool,
      now: () => clock,
      logStream: new Writable({ write(chunk, _encoding, done) { logs += chunk.toString(); done(); } }),
      mailer: {
        async sendPasswordReset(mail) {
          sentToken = mail.token;
          throw new Error(`Fallo SMTP al enviar a ${mail.to} el código ${mail.token}`);
        },
      },
    });

    const response = await requestReset({ email: "ada@example.com" });
    await vi.waitFor(() => expect(logs).toContain("No se pudo enviar el correo de recuperación"));

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual(REQUESTED);
    expect(logs).toContain("No se pudo enviar el correo de recuperación");
    expect(logs).not.toContain("ada@example.com");
    expect(logs).not.toContain(sentToken);
    expect(logs).not.toContain("Fallo SMTP");
  });

  it("responde sin esperar a emitir el código, para que el tiempo no revele si el correo existe (revisión de la #207)", async () => {
    await app.close();
    // La base de datos no llega a abrir la transacción del código: si la ruta la esperase, no respondería.
    const stalledPool = { query: pool.query.bind(pool), connect: () => new Promise(() => {}) } as unknown as Pool;
    app = buildApp({ pool: stalledPool, now: () => clock, mailer: recordingMailer });

    const response = await Promise.race([
      requestReset({ email: "ada@example.com" }),
      new Promise<"sin respuesta">((resolve) => setTimeout(() => resolve("sin respuesta"), 1000)),
    ]);

    expect(response).not.toBe("sin respuesta");
    expect(response !== "sin respuesta" && response.json()).toEqual(REQUESTED);
  });

  it("si el envío lanza un error síncrono, responde igual que con un correo no registrado (revisión de la #207)", async () => {
    await app.close();
    app = buildApp({
      pool,
      now: () => clock,
      mailer: {
        sendPasswordReset: () => {
          throw new Error("configuración SMTP no válida");
        },
      },
    });

    const response = await requestReset({ email: "ada@example.com" });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual(REQUESTED);
  });

  it("responde sin esperar a que termine el envío (R-07)", async () => {
    await app.close();
    app = buildApp({ pool, now: () => clock, mailer: { sendPasswordReset: () => new Promise<void>(() => {}) } });

    const response = await Promise.race([
      requestReset({ email: "ada@example.com" }),
      new Promise<"sin respuesta">((resolve) => setTimeout(() => resolve("sin respuesta"), 1000)),
    ]);

    expect(response).not.toBe("sin respuesta");
    expect(response !== "sin respuesta" && response.statusCode).toBe(202);
  });
});

describe("restablecimiento con el código (POST /auth/password-reset/confirm)", () => {
  const NEW_PASSWORD = "otra-contraseña-inventada";

  async function requestCode(): Promise<string> {
    const sent = mails.length;
    await requestReset({ email: "ada@example.com" });
    await vi.waitFor(() => expect(mails).toHaveLength(sent + 1));
    return mails.at(-1)!.token;
  }

  const confirmReset = (payload: unknown) =>
    app.inject({ method: "POST", url: "/auth/password-reset/confirm", payload: payload as Record<string, unknown> });

  const login = (password: string) =>
    app.inject({ method: "POST", url: "/auth/login", payload: { email: "ada@example.com", password } });

  const me = (token: string) =>
    app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });

  it("con un código válido fija la contraseña nueva y conserva los datos (C-01)", async () => {
    const token = await requestCode();

    const response = await confirmReset({ token, newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect((await login(PASSWORD)).statusCode).toBe(401);
    const session = await login(NEW_PASSWORD);
    expect(session.statusCode).toBe(200);
    expect((await me(session.json().token)).json()).toMatchObject({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
    });
  });

  it("cierra todas las sesiones abiertas y actualiza la fecha de modificación (C-06)", async () => {
    const sessions = [(await login(PASSWORD)).json().token, (await login(PASSWORD)).json().token];
    const token = await requestCode();
    clock = new Date("2026-12-11T10:10:00.000Z");

    await confirmReset({ token, newPassword: NEW_PASSWORD });

    for (const session of sessions) expect((await me(session)).statusCode).toBe(401);
    const { rows } = await pool.query<{ updated_at: Date }>("SELECT updated_at FROM users");
    expect(rows[0]!.updated_at).toEqual(clock);
  });

  const INVALID_CODE = { message: "El código no es válido o ha caducado." };

  it("un código solo vale una vez (C-02)", async () => {
    const token = await requestCode();
    await confirmReset({ token, newPassword: NEW_PASSWORD });

    const second = await confirmReset({ token, newPassword: "tercera-contraseña-inventada" });

    expect(second.statusCode).toBe(400);
    expect(second.json()).toEqual(INVALID_CODE);
    expect((await login(NEW_PASSWORD)).statusCode).toBe(200);
    expect((await login("tercera-contraseña-inventada")).statusCode).toBe(401);
  });

  it("a los 29 minutos el código todavía vale (C-03)", async () => {
    const token = await requestCode();
    clock = new Date("2026-12-11T10:29:00.000Z");

    expect((await confirmReset({ token, newPassword: NEW_PASSWORD })).statusCode).toBe(204);
  });

  it.each([
    ["caducado", async () => { const token = await requestCode(); clock = new Date("2026-12-11T10:31:00.000Z"); return token; }],
    ["anulado por una solicitud posterior", async () => {
      const token = await requestCode();
      clock = new Date("2026-12-11T10:01:00.000Z");
      await requestCode();
      return token;
    }],
    ["inventado", async () => "codigo-inventado-que-no-existe-en-la-base-de-datos"],
  ])("rechaza un código %s con 400 y no cambia nada (C-03)", async (_case, codeFor) => {
    const session = (await login(PASSWORD)).json().token;
    const token = await codeFor();

    const response = await confirmReset({ token, newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual(INVALID_CODE);
    expect((await login(PASSWORD)).statusCode).toBe(200);
    expect((await me(session)).statusCode).toBe(200);
  });

  const INVALID_DATA = "Los datos de recuperación no son válidos.";

  it.each([
    ["de 11 caracteres", "a".repeat(11)],
    ["de 257 caracteres", "a".repeat(257)],
  ])("rechaza una contraseña nueva %s sin gastar el código (C-04)", async (_case, newPassword) => {
    const token = await requestCode();

    const response = await confirmReset({ token, newPassword });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID_DATA, field: "newPassword" });
    expect((await login(PASSWORD)).statusCode).toBe(200);
    expect((await confirmReset({ token, newPassword: NEW_PASSWORD })).statusCode).toBe(204);
  });

  it("comprueba la política antes que el código (C-05)", async () => {
    const response = await confirmReset({ token: "codigo-inventado", newPassword: "corta" });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID_DATA, field: "newPassword" });
  });

  it.each([
    ["sin código", { newPassword: NEW_PASSWORD }, { field: "token" }],
    ["sin contraseña nueva", { token: "codigo" }, { field: "newPassword" }],
    ["con un código de más de 256 caracteres", { token: "a".repeat(257), newPassword: NEW_PASSWORD }, { field: "token" }],
    ["con un campo de más", { token: "codigo", newPassword: NEW_PASSWORD, email: "ada@example.com" }, {}],
  ])("responde 400 %s (C-09)", async (_case, payload, field) => {
    const response = await confirmReset(payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ message: INVALID_DATA, ...field });
  });

  describe("en una sola transacción (C-07)", () => {
    /** Pool que registra las sentencias del restablecimiento y, si se pide, simula un fallo al cerrar sesiones. */
    function recordingPool(real: Pool, statements: string[], failOnRevoke: boolean): Pool {
      const run = (target: Pick<Pool, "query">) => async (text: string, values?: unknown[]) => {
        statements.push(text.startsWith("UPDATE") ? text.split(/\s+/).slice(0, 2).join(" ") : text);
        if (failOnRevoke && text.startsWith("UPDATE sessions")) throw new Error("fallo simulado");
        return target.query(text, values);
      };
      return {
        query: run(real),
        connect: async () => {
          const client = await real.connect();
          return { query: run(client), release: () => client.release() };
        },
      } as unknown as Pool;
    }

    async function resetWith(failOnRevoke: boolean) {
      const token = await requestCode();
      const statements: string[] = [];
      await app.close();
      app = buildApp({ pool: recordingPool(pool, statements, failOnRevoke), now: () => clock, mailer: recordingMailer });
      const response = await confirmReset({ token, newPassword: NEW_PASSWORD });
      return { response, statements };
    }

    it("gasta el código, guarda la contraseña y cierra las sesiones entre BEGIN y COMMIT", async () => {
      const { response, statements } = await resetWith(false);

      expect(response.statusCode).toBe(204);
      // Las lecturas previas a la transacción (como comprobar el código antes del hash) no cuentan.
      expect(statements.filter((text) => !text.startsWith("SELECT"))).toEqual([
        "BEGIN", "UPDATE password_reset_tokens", "UPDATE users", "UPDATE sessions", "COMMIT",
      ]);
    });

    it("si falla un paso, deshace con ROLLBACK, nunca confirma y responde 500", async () => {
      const { response, statements } = await resetWith(true);

      expect(response.statusCode).toBe(500);
      expect(statements).toContain("ROLLBACK");
      expect(statements).not.toContain("COMMIT");
    });
  });

  it("no incluye el código ni las contraseñas en respuestas ni logs, y solo guarda el hash del código (C-08)", async () => {
    let logs = "";
    await app.close();
    app = buildApp({
      pool,
      now: () => clock,
      mailer: recordingMailer,
      logStream: new Writable({ write(chunk, _encoding, done) { logs += chunk.toString(); done(); } }),
    });
    const token = await requestCode();

    const responses = [
      await confirmReset({ token, newPassword: "corta" }),
      await confirmReset({ token, newPassword: NEW_PASSWORD }),
      await confirmReset({ token, newPassword: NEW_PASSWORD }),
    ];

    const { rows } = await pool.query("SELECT * FROM password_reset_tokens");
    const stored = JSON.stringify(rows);
    expect(logs).toContain("/auth/password-reset/confirm");
    for (const value of [token, PASSWORD, NEW_PASSWORD, "ada@example.com"]) {
      expect(logs).not.toContain(value);
      for (const response of responses) expect(response.body).not.toContain(value);
    }
    expect(stored).not.toContain(token);
    expect(stored).toContain(hashToken(token));
  });

  it.each([
    ["inventado", async () => "codigo-inventado-que-no-existe-en-la-base-de-datos"],
    ["caducado", async () => { const token = await requestCode(); clock = new Date("2026-12-11T10:31:00.000Z"); return token; }],
  ])("con un código %s no calcula el hash de la contraseña nueva (revisión de la #207)", async (_case, codeFor) => {
    const token = await codeFor();
    vi.mocked(hashPassword).mockClear();

    const response = await confirmReset({ token, newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(400);
    expect(hashPassword).not.toHaveBeenCalled();
  });
});
