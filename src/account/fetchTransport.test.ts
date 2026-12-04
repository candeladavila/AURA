import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { fetchTransport } from "./fetchTransport";

const origin = "https://cuentas.invalid";
const originalDispatcher = getGlobalDispatcher();
let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
});

describe("transporte con fetch", () => {
  it("envía método, cabeceras y cuerpo, y lee la respuesta JSON", async () => {
    agent.get(origin).intercept({
      path: "/auth/login",
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"email":"ada@example.com"}',
    }).reply(401, { message: "Correo o contraseña incorrectos." });

    const response = await fetchTransport()({
      method: "POST",
      url: new URL("/auth/login", origin),
      headers: { "content-type": "application/json" },
      body: '{"email":"ada@example.com"}',
    });

    expect(response).toEqual({ status: 401, body: { message: "Correo o contraseña incorrectos." } });
    agent.assertNoPendingInterceptors();
  });

  it("envía la cabecera Authorization en un GET sin cuerpo", async () => {
    agent.get(origin).intercept({
      path: "/auth/me",
      method: "GET",
      headers: { authorization: "Bearer token-inventado" },
    }).reply(200, { id: "1" });

    const response = await fetchTransport()({
      method: "GET",
      url: new URL("/auth/me", origin),
      headers: { authorization: "Bearer token-inventado" },
    });

    expect(response).toEqual({ status: 200, body: { id: "1" } });
  });

  it.each([
    ["vacío", ""],
    ["que no es JSON", "<html>error</html>"],
  ])("devuelve el cuerpo %s como undefined", async (_case, text) => {
    agent.get(origin).intercept({ path: "/auth/logout", method: "POST" }).reply(204, text);

    const response = await fetchTransport()({ method: "POST", url: new URL("/auth/logout", origin), headers: {} });

    expect(response).toEqual({ status: 204, body: undefined });
  });

  it("no sigue redirecciones", async () => {
    agent.get(origin).intercept({ path: "/auth/me", method: "GET" }).reply(302, "", {
      headers: { location: "https://otro.invalid/auth/me" },
    });

    await expect(fetchTransport()({ method: "GET", url: new URL("/auth/me", origin), headers: {} })).rejects.toThrow();
  });

  it("rechaza si falla la conexión", async () => {
    agent.get(origin).intercept({ path: "/auth/me", method: "GET" }).replyWithError(new Error("ECONNREFUSED"));

    await expect(fetchTransport()({ method: "GET", url: new URL("/auth/me", origin), headers: {} })).rejects.toThrow();
  });
});
