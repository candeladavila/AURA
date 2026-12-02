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
  ["groq", "https://api.groq.com", "/openai/v1/chat/completions", "llama-3.3-70b-versatile"],
  ["deepseek", "https://api.deepseek.com", "/chat/completions", "deepseek-chat"],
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
