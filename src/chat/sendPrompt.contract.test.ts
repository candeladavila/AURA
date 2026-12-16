import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendPrompt, type MaskedText } from "./sendPrompt";

const originalDispatcher = getGlobalDispatcher();
const prompt = "Revisa <SECRET_1>" as MaskedText;
let transport: MockAgent;

beforeEach(() => {
  transport = new MockAgent();
  transport.disableNetConnect();
  setGlobalDispatcher(transport);
});

afterEach(async () => {
  setGlobalDispatcher(originalDispatcher);
  await transport.close();
});

const chatCompletions = [
  ["openai", "https://api.openai.com", "/v1/chat/completions", "gpt-4.1-mini"],
  ["gemini", "https://generativelanguage.googleapis.com", "/v1beta/openai/chat/completions", "gemini-3.5-flash-lite"],
  ["groq", "https://api.groq.com", "/openai/v1/chat/completions", "openai/gpt-oss-120b"],
  ["deepseek", "https://api.deepseek.com", "/chat/completions", "deepseek-v4-pro"],
];

it.each(chatCompletions)("envía el modelo seleccionado a %s y devuelve su respuesta", async (id, origin, path, model) => {
  const key = "credencial-ficticia-de-" + id;
  const reply = "Respuesta de " + id;
  const getApiKey = vi.fn(async () => key);
  transport.get(origin).intercept({
    path, method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
  }).reply(200, { choices: [{ message: { content: reply } }] });

  const provider = { id, url: origin + path, protocol: "chat-completions" } as const;
  await expect(sendPrompt({ provider, model, prompt }, { getApiKey })).resolves.toBe(reply);
  expect(getApiKey).toHaveBeenCalledExactlyOnceWith(id);
  transport.assertNoPendingInterceptors();
});

const anthropic = {
  id: "anthropic",
  url: "https://api.anthropic.com/v1/messages",
  protocol: "anthropic-messages",
} as const;

const subscription = {
  id: "chatgpt-subscription",
  url: "https://api.openai.com/v1/responses",
  protocol: "chatgpt-responses",
} as const;

it("envía el prompt enmascarado con el token OAuth y solo acepta una respuesta completada", async () => {
  const key = "credencial-oauth-ficticia";
  const model = "modelo-de-suscripcion";
  const attempt = vi.fn();
  transport.get("https://api.openai.com").intercept({
    path: "/v1/responses", method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model, input: [{ role: "user", content: prompt }], store: false, stream: true }),
  }).reply(200, [
    'event: response.output_text.delta\r\ndata: {"type":"response.output_text.delta","delta":"Hola "}\r\n\r\n',
    'data: {"type":"response.output_text.delta","delta":"mundo"}\n\n',
    'data: {"type":"response.completed","response":{"usage":{"input_tokens":4,"output_tokens":2,"total_tokens":6}}}\n\n',
  ].join(""), { headers: { "content-type": "text/event-stream" } });
  await expect(sendPrompt({ provider: subscription, model, prompt }, { getApiKey: async () => key }, attempt))
    .resolves.toBe("Hola mundo");
  expect(attempt).toHaveBeenCalledWith({ sentAt: expect.any(Number), tokens: { input: 4, output: 2, total: 6 } });
});

it("rechaza un stream truncado aunque haya recibido texto", async () => {
  transport.get("https://api.openai.com").intercept({ path: "/v1/responses", method: "POST" })
    .reply(200, 'data: {"type":"response.output_text.delta","delta":"Texto incompleto"}\n\n');
  await expect(sendPrompt({ provider: subscription, model: "modelo-elegido", prompt }, { getApiKey: async () => "token-ficticio" }))
    .rejects.toMatchObject({ code: "PROVIDER" });
});

it("no envía el token de ChatGPT a un endpoint distinto del oficial", async () => {
  const getApiKey = vi.fn(async () => "token-ficticio");
  await expect(sendPrompt({
    provider: { ...subscription, url: "https://ejemplo.invalid/v1/responses" }, model: "modelo-elegido", prompt,
  }, { getApiKey })).rejects.toMatchObject({ code: "ENDPOINT" });
  expect(getApiKey).not.toHaveBeenCalled();
});

it("envía el modelo seleccionado a Anthropic y reúne los bloques de texto en orden", async () => {
  const key = "credencial-ficticia-de-anthropic";
  const model = "claude-haiku-4-5-20251001";
  const getApiKey = vi.fn(async () => key);
  transport.get("https://api.anthropic.com").intercept({
    path: "/v1/messages", method: "POST",
    headers: (headers) =>
      headers["x-api-key"] === key &&
      headers["anthropic-version"] === "2023-06-01" &&
      headers["content-type"] === "application/json" &&
      !Object.hasOwn(headers, "authorization"),
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], max_tokens: 1024 }),
  }).reply(200, {
    content: [
      { type: "thinking", thinking: "No mostrar" },
      { type: "text", text: "Primera parte." },
      { type: "text", text: " Segunda parte." },
    ],
  });

  await expect(sendPrompt({ provider: anthropic, model, prompt }, { getApiKey }))
    .resolves.toBe("Primera parte. Segunda parte.");
  expect(getApiKey).toHaveBeenCalledExactlyOnceWith("anthropic");
  transport.assertNoPendingInterceptors();
});

it("rechaza el texto de un proveedor que devuelve su propia credencial", async () => {
  const key = "credencial-ficticia-repetida-por-el-proveedor";
  transport.get("https://api.anthropic.com").intercept({ path: "/v1/messages", method: "POST" })
    .reply(200, { content: [{ type: "text", text: "Respuesta con " + key }] });

  await expect(sendPrompt({ provider: anthropic, model: "modelo-elegido", prompt }, { getApiKey: async () => key }))
    .rejects.toMatchObject({ code: "PROVIDER", message: "El proveedor no devolvió una respuesta válida." });
  transport.assertNoPendingInterceptors();
});

it("oculta la credencial seleccionada si queda en el prompt tras el enmascarado", async () => {
  const key = "credencial-ficticia-sin-patron-conocido";
  const model = "modelo-elegido";
  transport.get("https://api.anthropic.com").intercept({
    path: "/v1/messages", method: "POST",
    headers: { "x-api-key": key },
    body: JSON.stringify({ model, messages: [{ role: "user", content: "Revisa <SECRET_API_KEY>" }], max_tokens: 1024 }),
  }).reply(200, { content: [{ type: "text", text: "Respuesta" }] });

  await expect(sendPrompt({
    provider: anthropic, model, prompt: `Revisa ${key}` as MaskedText,
  }, { getApiKey: async () => key })).resolves.toBe("Respuesta");
  transport.assertNoPendingInterceptors();
});
