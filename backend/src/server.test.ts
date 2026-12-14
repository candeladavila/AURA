import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { AddressInfo } from "node:net";
import { Writable } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import selfsigned from "selfsigned";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFakeSmtpServer } from "../test/fakeSmtpServer";
import { createTestDatabase } from "../test/testDatabase";
import { loadConfig, startServer } from "./server";

describe("configuración del servidor (CP-10)", () => {
  it("no arranca sin certificado y clave TLS", () => {
    expect(() => loadConfig({ DATABASE_URL: "postgres://aura@127.0.0.1:5432/aura_accounts" })).toThrow(
      "El backend solo arranca con HTTPS: define TLS_CERT_PATH y TLS_KEY_PATH.",
    );
  });

  it("no arranca sin la conexión a la base de datos", () => {
    expect(() => loadConfig({ TLS_CERT_PATH: "cert.pem", TLS_KEY_PATH: "key.pem" })).toThrow(
      "Define DATABASE_URL con la conexión a PostgreSQL.",
    );
  });

  it.each(["no-es-un-numero", "0", "70000", "8443.5"])("no arranca con un PORT no válido (%j)", (port) => {
    expect(() =>
      loadConfig({
        DATABASE_URL: "postgres://aura@127.0.0.1:5432/aura_accounts",
        TLS_CERT_PATH: "cert.pem",
        TLS_KEY_PATH: "key.pem",
        PORT: port,
      }),
    ).toThrow("PORT debe ser un número entero entre 1 y 65535.");
  });

  it("lee el certificado, la clave y el puerto del entorno", () => {
    const dir = mkdtempSync(join(tmpdir(), "aura-tls-"));
    try {
      writeFileSync(join(dir, "cert.pem"), "certificado-inventado");
      writeFileSync(join(dir, "key.pem"), "clave-inventada");

      const config = loadConfig({
        DATABASE_URL: "postgres://aura@127.0.0.1:5432/aura_accounts",
        TLS_CERT_PATH: join(dir, "cert.pem"),
        TLS_KEY_PATH: join(dir, "key.pem"),
        PORT: "8443",
      });

      expect(config).toEqual({
        databaseUrl: "postgres://aura@127.0.0.1:5432/aura_accounts",
        tls: { cert: "certificado-inventado", key: "clave-inventada" },
        host: "127.0.0.1",
        port: 8443,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("configuración del servidor de correo (HU13-T03, ADR-013)", () => {
  let dir: string;
  let base: NodeJS.ProcessEnv;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "aura-tls-"));
    writeFileSync(join(dir, "cert.pem"), "certificado-inventado");
    writeFileSync(join(dir, "key.pem"), "clave-inventada");
    base = {
      DATABASE_URL: "postgres://aura@127.0.0.1:5432/aura_accounts",
      TLS_CERT_PATH: join(dir, "cert.pem"),
      TLS_KEY_PATH: join(dir, "key.pem"),
    };
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("sin SMTP_HOST no configura el envío de correo", () => {
    expect(loadConfig(base).mail).toBeUndefined();
  });

  it("lee el servidor SMTP y el remitente del entorno", () => {
    const config = loadConfig({ ...base, SMTP_HOST: "127.0.0.1", SMTP_PORT: "1025", MAIL_FROM: "no-reply@aura.localhost" });

    expect(config.mail).toEqual({ host: "127.0.0.1", port: 1025, from: "no-reply@aura.localhost" });
  });

  const SMTP = { SMTP_HOST: "127.0.0.1", SMTP_PORT: "1025", MAIL_FROM: "no-reply@aura.localhost" };

  it.each([undefined, "no-es-un-numero", "0", "70000", "1025.5"])("no arranca con un SMTP_PORT no válido (%j)", (port) => {
    expect(() => loadConfig({ ...base, ...SMTP, SMTP_PORT: port })).toThrow(
      "SMTP_PORT debe ser un número entero entre 1 y 65535.",
    );
  });

  it.each([undefined, "", "no-es-un-correo"])("no arranca sin un remitente válido en MAIL_FROM (%j)", (from) => {
    expect(() => loadConfig({ ...base, ...SMTP, MAIL_FROM: from })).toThrow(
      "Define MAIL_FROM con la dirección del remitente.",
    );
  });

  it.each(["smtp.example.com", "192.0.2.10"])("no arranca con un SMTP_HOST fuera del equipo (%j): el envío va sin TLS", (host) => {
    expect(() => loadConfig({ ...base, ...SMTP, SMTP_HOST: host })).toThrow(
      "SMTP_HOST debe ser 127.0.0.1, ::1 o localhost: el correo se envía sin TLS y no puede salir del equipo (ADR-013).",
    );
  });

  it.each(["localhost", "::1"])("admite el servidor SMTP local en %j", (host) => {
    expect(loadConfig({ ...base, ...SMTP, SMTP_HOST: host }).mail?.host).toBe(host);
  });
});

describe("servidor HTTPS (CP-10)", () => {
  let server: FastifyInstance;
  let port: number;
  let cert: string;

  beforeAll(async () => {
    const generated = await selfsigned.generate([{ name: "commonName", value: "localhost" }]);
    cert = generated.cert;
    server = await startServer({
      pool: createTestDatabase().pool,
      tls: { cert, key: generated.private },
      host: "127.0.0.1",
      port: 0,
    });
    port = (server.server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await server.close();
  });

  const post = (send: typeof httpsRequest | typeof httpRequest) =>
    new Promise<{ status: number | undefined; body: string } | { error: string }>((resolve) => {
      const req = send(
        { host: "127.0.0.1", port, path: "/auth/login", method: "POST", ca: cert, servername: "localhost",
          headers: { "content-type": "application/json" } },
        (res) => {
          let body = "";
          res.on("data", (chunk) => (body += chunk));
          res.on("end", () => resolve({ status: res.statusCode, body }));
        },
      );
      req.on("error", (error) => resolve({ error: error.message }));
      req.end("{}");
    });

  it("atiende las peticiones por HTTPS", async () => {
    const result = await post(httpsRequest);

    expect(result).toMatchObject({ status: 400 });
  });

  it("no atiende las peticiones HTTP sin cifrar", async () => {
    const result = await post(httpRequest);

    expect(result).not.toMatchObject({ body: expect.stringContaining("no son válidos") });
    expect("status" in result && result.status === 400 && result.body.includes("message")).toBe(false);
  });
});

describe("correo de recuperación con el servidor SMTP configurado (HU13-T03)", () => {
  const TLS = selfsigned.generate([{ name: "commonName", value: "localhost" }]);

  async function serverWithSmtp(smtpPort: number, logStream?: NodeJS.WritableStream): Promise<FastifyInstance> {
    const { cert, private: key } = await TLS;
    const server = await startServer({
      pool: createTestDatabase().pool,
      tls: { cert, key },
      host: "127.0.0.1",
      port: 0,
      mail: { host: "127.0.0.1", port: smtpPort, from: "no-reply@aura.localhost" },
      ...(logStream ? { logStream } : {}),
    });
    await server.inject({
      method: "POST",
      url: "/auth/register",
      payload: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: "contraseña-inventada-segura" },
    });
    return server;
  }

  /** Espera a que se cumpla la condición: el envío no se espera en la respuesta. */
  async function eventually(condition: () => boolean): Promise<void> {
    for (let i = 0; i < 100 && !condition(); i++) await new Promise((resolve) => setTimeout(resolve, 20));
  }

  it("envía el código al correo del usuario por el servidor SMTP", async () => {
    const smtp = await startFakeSmtpServer();
    const server = await serverWithSmtp(smtp.port);
    try {
      const response = await server.inject({ method: "POST", url: "/auth/password-reset/request", payload: { email: "ada@example.com" } });
      await eventually(() => smtp.mails.length > 0);

      expect(response.statusCode).toBe(202);
      expect(smtp.mails.map((mail) => mail.to)).toEqual([["ada@example.com"]]);
    } finally {
      await server.close();
      await smtp.close();
    }
  });

  it("si el envío falla, lo registra sin la dirección ni la respuesta del servidor", async () => {
    let logs = "";
    const smtp = await startFakeSmtpServer({ rejectRecipients: true });
    const server = await serverWithSmtp(
      smtp.port,
      new Writable({ write(chunk, _encoding, done) { logs += chunk.toString(); done(); } }),
    );
    try {
      const response = await server.inject({ method: "POST", url: "/auth/password-reset/request", payload: { email: "ada@example.com" } });
      await eventually(() => logs.includes("No se pudo enviar el correo de recuperación"));

      expect(response.statusCode).toBe(202);
      expect(logs).toContain("No se pudo enviar el correo de recuperación");
      expect(logs).toContain("PasswordResetMailError");
      expect(logs).not.toContain("ada@example.com");
      expect(logs).not.toContain("Recipient address rejected");
    } finally {
      await server.close();
      await smtp.close();
    }
  });
});
