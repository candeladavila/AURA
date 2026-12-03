import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import selfsigned from "selfsigned";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
