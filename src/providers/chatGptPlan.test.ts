import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { expect, it, vi } from "vitest";
import * as subscriptions from "./subscriptionClients";

const clientId = "oaiapp_test-repo";
const access = "access-token-ficticio";
const refresh = "refresh-token-ficticio";
const newAccess = "access-rotado-ficticio";
const newRefresh = "refresh-rotado-ficticio";
const identity = "identidad-ficticia";
const issuer = "https://auth.openai.com";
const scope = "openid offline_access resource.invoke chatgpt.tokens.use.direct";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "clave-prueba", use: "sig", alg: "RS256" };

function jwt(nonce: string, audience = clientId) {
  const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = enc({ alg: "RS256", kid: jwk.kid });
  const body = enc({ nonce, iss: issuer, aud: audience, sub: identity, exp: Math.floor(Date.now() / 1000) + 3600 });
  const message = header + "." + body;
  return message + "." + sign("RSA-SHA256", Buffer.from(message), privateKey).toString("base64url");
}

function fixture(grant = scope, audience = clientId) {
  let authorization!: URL;
  let now = Date.now();
  const storage = new Map<string, string>();
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === "/.well-known/jwks.json") return Response.json({ keys: [jwk] });
    if (url.pathname === "/v1/models") return Response.json({ models: [
      { slug: "modelo-visible", display_name: "Modelo visible", visibility: "list" },
      { slug: "oculto", display_name: "Oculto", visibility: "hidden" },
    ] });
    if (url.pathname.endsWith("/revoke")) return new Response(null);
    if (url.pathname.endsWith("/token")) {
      const body = new URLSearchParams(String(init?.body));
      expect(body.get("client_id")).toBe(clientId);
      if (body.get("grant_type") === "authorization_code") {
        expect(body.get("code")).toBe("codigo-de-prueba");
        expect(body.get("redirect_uri")).toBe(authorization.searchParams.get("redirect_uri"));
        expect(createHash("sha256").update(body.get("code_verifier")!).digest("base64url"))
          .toBe(authorization.searchParams.get("code_challenge"));
        return Response.json({
          access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 3600, scope: grant,
          id_token: jwt(authorization.searchParams.get("nonce")!, audience),
        });
      }
      expect(body.get("refresh_token")).toBe(refresh);
      return Response.json({ access_token: newAccess, refresh_token: newRefresh, token_type: "Bearer", expires_in: 3600, scope });
    }
    throw new Error("Destino inesperado: " + url.origin + url.pathname);
  });
  expect(typeof subscriptions.ChatGptPlan).toBe("function");
  const plan = new subscriptions.ChatGptPlan({
    get: async (key) => storage.get(key),
    store: async (key, value) => { storage.set(key, value); },
    delete: async (key) => { storage.delete(key); },
  }, fetcher, () => now);
  const open = async (url: URL) => {
    authorization = url;
    expect(url.origin).toBe(issuer);
    expect(url.searchParams.get("client_id")).toBe("dynamic_agent_client");
    const callback = new URL(url.searchParams.get("redirect_uri")!);
    expect(callback.hostname).toBe("127.0.0.1");
    callback.search = new URLSearchParams({ client_id: clientId, code: "codigo-de-prueba", state: "incorrecto" }).toString();
    expect((await fetch(callback)).status).toBe(400);
    callback.searchParams.set("state", url.searchParams.get("state")!);
    expect((await fetch(callback)).status).toBe(200);
    return true;
  };
  return {
    plan, open, fetcher, storage,
    expire: () => { now += 3_600_000; },
  };
}

it("valida PKCE, estado y firma, filtra los modelos y renueva la sesión una sola vez", async () => {
  const { plan, open, fetcher, expire, storage } = fixture();
  await expect(plan.connect(open)).resolves.toEqual({
    models: [{ id: "modelo-visible", label: "Modelo visible" }],
  });
  const modelCall = fetcher.mock.calls.find(([url]) => String(url).endsWith("/v1/models"));
  expect(modelCall?.[1]).toMatchObject({ headers: { Authorization: `Bearer ${access}` }, redirect: "error" });
  expire();
  await expect(Promise.all([plan.accessToken(), plan.accessToken()])).resolves.toEqual([newAccess, newAccess]);
  expect(fetcher.mock.calls.filter(([, init]) => String(init?.body).includes("grant_type=refresh_token"))).toHaveLength(1);
  await expect(plan.disconnect()).resolves.toBe(true);
  expect([...storage.values()].join(" ")).not.toContain(newRefresh);
  expect(fetcher.mock.calls.at(-1)?.[0]).toBe(issuer + "/api/accounts/oauth/revoke");
  await expect(plan.accessToken()).resolves.toBeUndefined();
});

it.each([
  ["sin permiso de inferencia", "openid", clientId],
  ["con audiencia incorrecta", scope, "otro-cliente"],
])("rechaza el inicio de sesión %s sin conservar credenciales", async (_case, grant, audience) => {
  const { plan, open, fetcher, storage } = fixture(grant, audience);
  await expect(plan.connect(open)).rejects.toThrow();
  expect([...storage.values()].join(" ")).not.toContain(refresh);
  expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("/v1/models"))).toBe(false);
});
