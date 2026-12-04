import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import selfsigned from "selfsigned";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { httpsTransport } from "./httpsTransport";

let server: Server;
let cert: string;
let base: string;
let lastHeaders: import("node:http").IncomingHttpHeaders | undefined;
const received: { method: string | undefined; url: string | undefined; authorization: string | undefined; body: string }[] = [];

beforeAll(async () => {
  const generated = await selfsigned.generate([{ name: "commonName", value: "localhost" }]);
  cert = generated.cert;
  server = createServer({ cert, key: generated.private }, (request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      lastHeaders = request.headers;
      received.push({ method: request.method, url: request.url, authorization: request.headers.authorization, body });
      if (request.url === "/auth/logout") {
        response.writeHead(204).end();
        return;
      }
      response.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `https://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe("transporte HTTPS", () => {
  it("envía la petición y lee la respuesta JSON confiando en la autoridad indicada", async () => {
    const send = httpsTransport({ ca: cert });

    const response = await send({
      method: "POST",
      url: new URL("/auth/register", base),
      headers: { "content-type": "application/json", authorization: "Bearer token-inventado" },
      body: '{"email":"ada@example.com"}',
    });

    expect(response).toEqual({ status: 201, body: { ok: true } });
    expect(received.at(-1)).toEqual({
      method: "POST",
      url: "/auth/register",
      authorization: "Bearer token-inventado",
      body: '{"email":"ada@example.com"}',
    });
  });

  it("devuelve el cuerpo vacío como undefined", async () => {
    const response = await httpsTransport({ ca: cert })({ method: "POST", url: new URL("/auth/logout", base), headers: {} });

    expect(response).toEqual({ status: 204, body: undefined });
  });

  it("rechaza un certificado en el que no confía", async () => {
    await expect(httpsTransport()({ method: "GET", url: new URL("/auth/me", base), headers: {} })).rejects.toThrow();
  });
});

describe("cabeceras del cuerpo (revisión de la #100)", () => {
  it("envía content-length y no fragmenta el cuerpo", async () => {
    const body = '{"email":"ada@example.com","password":"contraseña-inventada"}';

    await httpsTransport({ ca: cert })({
      method: "POST",
      url: new URL("/auth/register", base),
      headers: { "content-type": "application/json" },
      body,
    });

    expect(lastHeaders?.["content-length"]).toBe(String(Buffer.byteLength(body)));
    expect(lastHeaders?.["transfer-encoding"]).toBeUndefined();
  });
});
