import { afterEach, expect, it, vi } from "vitest";
import { sendPrompt, type PromptRequest } from "./sendPrompt";

const key = "aura-clave-ficticia-solo-pruebas";
const credentials = { getApiKey: async () => key };
const reply = { choices: [{ message: { content: "Respuesta" } }], usage: { prompt_tokens: 3 } };
const deepSeekOrigin = "https://api.deepseek.com";

afterEach(() => vi.unstubAllGlobals());

function send(id: string, origin = "https://proveedor.invalid") {
  const request: PromptRequest = {
    provider: { id, chatCompletionsUrl: origin + "/chat/completions" },
    model: "modelo-prueba",
    prompt: "Texto <SECRET_1>" as PromptRequest["prompt"],
  };
  const attempt = vi.fn();
  const notice = vi.fn();
  const result = Reflect.apply(sendPrompt, undefined, [request, credentials, attempt, notice]) as Promise<string>;
  return { result, attempt, notice };
}

it.each([
  ["openai", "x-ratelimit-limit-requests", "x-ratelimit-remaining-requests"],
  ["openai", "x-ratelimit-limit-project-tokens", "x-ratelimit-remaining-project-tokens"],
  ["anthropic", "anthropic-ratelimit-input-tokens-limit", "anthropic-ratelimit-input-tokens-remaining"],
  ["groq", "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens"],
])("avisa cerca del límite comunicado por %s y conserva los datos de historial", async (id, max, remaining) => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(reply, {
    headers: { [max]: "10000", [remaining]: "1000", "x-request-id": key },
  })));
  const { result, notice, attempt } = send(id);
  await expect(result).resolves.toBe("Respuesta");
  expect(notice).toHaveBeenCalledExactlyOnceWith("near-limit");
  expect(attempt).toHaveBeenCalledExactlyOnceWith({
    sentAt: expect.any(Number), tokens: { input: 3, output: null, total: null },
  });
});

it.each([
  ["100", null, "unknown"],
  ["100", "9.5", "unknown"],
  ["100", "101", "unknown"],
  ["0", "0", "unknown"],
  ["100", "-1", "unknown"],
  ["100", "11", undefined],
])("interpreta límite %s y restante %s solo con cifras coherentes", async (limit, remaining, expected) => {
  const headers = new Headers({ "x-ratelimit-limit-requests": limit });
  if (remaining !== null) headers.set("x-ratelimit-remaining-requests", remaining);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(reply, { headers })));
  const { result, notice } = send("openai");
  await expect(result).resolves.toBe("Respuesta");
  expect(notice.mock.calls).toEqual(expected === undefined ? [] : [[expected]]);
});

it.each([
  ["openai", 429, { code: "credit_balance_exhausted" }, {}, "insufficient-balance"],
  ["openai", 429, { type: "insufficient_quota", code: "insufficient_quota" }, {}, "unknown-limit"],
  ["openai", 429, { code: "rate_limit_exceeded" }, {}, "rate-limited"],
  ["openai", 429, { code: "project_spend_limit_exceeded" }, {}, "spend-limit"],
  ["anthropic", 429, { details: { error_code: "enforced_spend_limit_reached" } }, {}, "spend-limit"],
  ["anthropic", 429, { type: "rate_limit_error" }, { "retry-after": "5" }, "rate-limited"],
  ["anthropic", 429, { type: "rate_limit_error" }, {}, "unknown-limit"],
  ["anthropic", 402, { type: "billing_error" }, {}, "billing-error"],
  ["groq", 400, { code: "blocked_api_access" }, {}, "spend-limit"],
  ["groq", 429, {}, {}, "rate-limited"],
  ["deepseek", 402, {}, {}, "insufficient-balance"],
  ["deepseek", 429, {}, {}, "rate-limited"],
  ["gemini", 429, { status: "RESOURCE_EXHAUSTED" }, {}, "gemini-limit"],
] as const)("%s HTTP %i produce el aviso %j sin sustituir el error habitual", async (id, status, error, headers, expected) => {
  const fetch = vi.fn(async () => Response.json({ error: { ...error, message: key } }, { status, headers }));
  vi.stubGlobal("fetch", fetch);
  const { result, notice, attempt } = send(id);
  await expect(result).rejects.toMatchObject({ code: "PROVIDER", message: "El proveedor no devolvió una respuesta válida." });
  expect(notice).toHaveBeenCalledExactlyOnceWith(expected);
  expect(attempt).toHaveBeenCalledExactlyOnceWith({
    sentAt: expect.any(Number), tokens: { input: null, output: null, total: null },
  });
  expect(fetch).toHaveBeenCalledOnce();
});

it("Gemini desconoce el restante aunque una respuesta incluya cabeceras no documentadas", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(reply, {
    headers: { "x-ratelimit-limit-requests": "100", "x-ratelimit-remaining-requests": "1" },
  })));
  const { result, notice } = send("gemini");
  await expect(result).resolves.toBe("Respuesta");
  expect(notice).toHaveBeenCalledExactlyOnceWith("gemini-unknown");
});

it.each([
  [{ is_available: true, balance_infos: [{ currency: "USD", total_balance: "1.00" }] }, "low-balance"],
  [{ is_available: true, balance_infos: [{ currency: "CNY", total_balance: "1.01" }] }, undefined],
  [{ is_available: true, balance_infos: [{ currency: "USD", total_balance: "0.5" }, { currency: "CNY", total_balance: "2" }] }, undefined],
  [{ is_available: false }, "insufficient-balance"],
  [{ is_available: true, balance_infos: [{ currency: "USD", total_balance: "-1" }] }, "unknown"],
  [{ is_available: true, balance_infos: [] }, "unknown"],
])("consulta el saldo de DeepSeek con un GET separado, sin alterar el intento del historial", async (balance, expected) => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json(reply))
    .mockResolvedValueOnce(Response.json(balance));
  vi.stubGlobal("fetch", fetch);
  const { result, notice, attempt } = send("deepseek", deepSeekOrigin);
  await expect(result).resolves.toBe("Respuesta");
  expect(fetch).toHaveBeenCalledTimes(2);
  const [url, options] = fetch.mock.calls[1]!;
  expect(String(url)).toBe(deepSeekOrigin + "/user/balance");
  expect(options).toMatchObject({ method: "GET", headers: { Authorization: `Bearer ${key}` }, redirect: "error" });
  expect(options).not.toHaveProperty("body");
  expect(notice.mock.calls).toEqual(expected === undefined ? [] : [[expected]]);
  expect(attempt).toHaveBeenCalledOnce();
});

it("omite el GET de saldo si el envío usa un destino distinto del oficial de DeepSeek", async () => {
  const fetch = vi.fn(async () => Response.json(reply));
  vi.stubGlobal("fetch", fetch);
  const { result, notice } = send("deepseek");
  await expect(result).resolves.toBe("Respuesta");
  expect(fetch).toHaveBeenCalledOnce();
  expect(notice).toHaveBeenCalledExactlyOnceWith("unknown");
});

it("conserva la respuesta si fallan las cabeceras o la consulta de saldo", async () => {
  const response = Response.json(reply);
  vi.spyOn(response.headers, "get").mockImplementation(() => { throw new Error(key); });
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(response)
    .mockResolvedValueOnce(Response.json(reply))
    .mockRejectedValueOnce(new Error(key));
  vi.stubGlobal("fetch", fetch);
  for (const [id, origin] of [["openai", undefined], ["deepseek", deepSeekOrigin]] as const) {
    const { result, notice } = send(id, origin);
    await expect(result).resolves.toBe("Respuesta");
    expect(notice).toHaveBeenCalledExactlyOnceWith("unknown");
  }
});

it("si falla la lectura del error, conserva el error y deja la causa del 429 sin confirmar", async () => {
  const body = new ReadableStream<Uint8Array>({ start(controller) { controller.error(new Error(key)); } });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status: 429 })));
  const { result, notice } = send("openai");
  await expect(result).rejects.toMatchObject({ code: "PROVIDER", message: "El proveedor no devolvió una respuesta válida." });
  expect(notice).toHaveBeenCalledExactlyOnceWith("unknown-limit");
});
