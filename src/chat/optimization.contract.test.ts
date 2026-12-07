import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import type { MaskedText } from "../masking/mask-secrets";
import type { OptimizationInput, OptimizationResult } from "../optimization/optimizePrompt";
import { sendConversation } from "./conversation";

// Contrato de HU05-T02 (docs/hu05-modulo-optimizacion.md#prueba-de-contrato) entre el flujo de envío y el optimizador.

const origin = "https://proveedor.invalid";
const fakeSecret = "AKIA" + "EXAMPLE000000000";
const originalDispatcher = getGlobalDispatcher();
let directory: string;
let agent: MockAgent;
let secrets: Map<string, string>;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-optimizacion-"));
  secrets = new Map();
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  await deactivate();
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
  await rm(directory, { recursive: true, force: true });
});

async function openChat() {
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  const chat = await history.createChat("Prueba");
  return { history, chatId: chat.id };
}

/** Intercepta el envío y devuelve el prompt que recibió el proveedor. */
function captureProviderPrompt(): { readonly prompt: string } {
  const sent = { prompt: "" };
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => { sent.prompt = JSON.parse(body).messages[0].content; return true; },
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  return sent;
}

const provider = { id: "simulado", chatCompletionsUrl: `${origin}/chat` };
const readChatApiKeys = async () => new Map([[provider.id, "clave-ficticia"]]);
const counterFor = () => undefined;

it("el optimizador recibe solo el prompt enmascarado y la pareja, y el proveedor recibe el optimizado", async () => {
  const { history, chatId } = await openChat();
  const sent = captureProviderPrompt();
  const optimize = vi.fn(async (input: OptimizationInput): Promise<OptimizationResult> => ({
    status: "optimized", original: input.prompt, optimized: `${input.prompt} (optimizado)` as MaskedText,
    tokens: { before: 10, after: 8, counterId: "simulado", estimate: true },
  }));

  const result = await sendConversation({
    history, chatId, text: `Revisa AWS=${fakeSecret}`, model: "modelo-simulado", provider, readChatApiKeys,
    optimize, counterFor,
  });

  expect(result).toEqual({ ok: true, reply: "Respuesta" });
  const [user] = history.getMaskedMessages(chatId);
  expect(optimize).toHaveBeenCalledExactlyOnceWith(
    { prompt: user?.content, pair: { providerId: "simulado", model: "modelo-simulado" } },
    counterFor,
  );
  expect(Object.keys(optimize.mock.calls[0]?.[0] ?? {})).toEqual(["prompt", "pair"]);
  expect(user?.content).toMatch(/^Revisa AWS=<SECRET_[^>]+>$/);
  expect(sent.prompt).toBe(`${user?.content} (optimizado)`);
  expect(user?.optimizedContent).toBe(sent.prompt);
  expect(JSON.stringify(history.getMaskedMessages(chatId))).not.toContain(fakeSecret);
  agent.assertNoPendingInterceptors();
});

const failures: [string, (input: OptimizationInput) => Promise<OptimizationResult>][] = [
  ["devuelve failed", async ({ prompt }) => ({ status: "failed", original: prompt, optimized: prompt })],
  ["rechaza la promesa", async () => { throw new Error(`Fallo interno con ${fakeSecret}`); }],
];

it.each(failures)("si el optimizador %s, envía el original enmascarado y avisa con O-01", async (_case, optimize) => {
  const { history, chatId } = await openChat();
  const sent = captureProviderPrompt();

  const result = await sendConversation({
    history, chatId, text: `Revisa AWS=${fakeSecret}`, model: "modelo-simulado", provider, readChatApiKeys,
    optimize, counterFor,
  });

  expect(result).toEqual({
    ok: true, reply: "Respuesta", notice: "No se pudo optimizar el prompt; se ha enviado sin optimizar.",
  });
  const [user] = history.getMaskedMessages(chatId);
  expect(sent.prompt).toBe(user?.content);
  expect(user?.optimizedContent).toBeUndefined();
  expect(JSON.stringify(history.getMaskedMessages(chatId))).not.toContain(fakeSecret);
  agent.assertNoPendingInterceptors();
});

it("si el prompt no se optimiza, lo envía sin aviso y el historial no guarda versión optimizada", async () => {
  const { history, chatId } = await openChat();
  const sent = captureProviderPrompt();

  const result = await sendConversation({
    history, chatId, text: "Hola", model: "modelo-simulado", provider, readChatApiKeys,
    optimize: async ({ prompt }) => ({ status: "unchanged", original: prompt, optimized: prompt, reason: "no_opportunity" }),
    counterFor,
  });

  expect(result).toEqual({ ok: true, reply: "Respuesta" });
  expect(sent.prompt).toBe("Hola");
  expect(history.getMaskedMessages(chatId)[0]?.optimizedContent).toBeUndefined();
  agent.assertNoPendingInterceptors();
});

it("al reintentar vuelve a optimizar el prompt guardado y sustituye el resultado anterior", async () => {
  const { history, chatId } = await openChat();
  agent.get(origin).intercept({ path: "/chat", method: "POST" }).reply(503, {});
  let prepared: Parameters<NonNullable<Parameters<typeof sendConversation>[0]["onPrepared"]>>[0] | undefined;
  const first = await sendConversation({
    history, chatId, text: `Revisa AWS=${fakeSecret}`, model: "modelo-simulado", provider, readChatApiKeys,
    optimize: async ({ prompt }) => ({
      status: "optimized", original: prompt, optimized: `${prompt} (optimizado)` as MaskedText,
      tokens: { before: 10, after: 8, counterId: "simulado", estimate: true },
    }),
    counterFor,
    onPrepared: (prompt) => { prepared = prompt; },
  });
  expect(first.ok).toBe(false);
  expect(history.getMaskedMessages(chatId)[0]?.optimizedContent).toBeDefined();
  const sent = captureProviderPrompt();

  const optimize = vi.fn(async ({ prompt }: OptimizationInput): Promise<OptimizationResult> =>
    ({ status: "unchanged", original: prompt, optimized: prompt, reason: "no_counter" }));
  const retried = await sendConversation({
    history, chatId, text: "", model: "otro-modelo", provider, readChatApiKeys,
    ...(prepared ? { preparedPrompt: prepared } : {}), optimize, counterFor,
  });

  expect(retried).toEqual({ ok: true, reply: "Respuesta" });
  const messages = history.getMaskedMessages(chatId);
  expect(messages.filter(({ role }) => role === "user")).toHaveLength(1);
  expect(optimize).toHaveBeenCalledExactlyOnceWith(
    { prompt: messages[0]?.content, pair: { providerId: "simulado", model: "otro-modelo" } }, counterFor,
  );
  expect(sent.prompt).toBe(messages[0]?.content);
  expect(messages[0]?.optimizedContent).toBeUndefined();
  agent.assertNoPendingInterceptors();
});

it("protege las claves de otro proveedor en la entrada y la salida del optimizador", async () => {
  const { history, chatId } = await openChat();
  const sent = captureProviderPrompt();
  const otherKey = "credencial-ficticia-de-otro-proveedor";
  const configured = await readChatApiKeys();
  configured.set("otro", otherKey);
  const optimize = vi.fn(async ({ prompt }: OptimizationInput): Promise<OptimizationResult> => ({
    status: "optimized", original: prompt,
    optimized: `${prompt} (resumen: ${otherKey})` as MaskedText,
    tokens: { before: 10, after: 8, counterId: "simulado", estimate: true },
  }));

  const result = await sendConversation({
    history, chatId, provider, model: "modelo-simulado", text: `Revisa ${otherKey}`,
    readChatApiKeys: async () => configured, optimize, counterFor,
  });

  expect(result).toEqual({ ok: true, reply: "Respuesta" });
  expect(optimize).toHaveBeenCalledExactlyOnceWith({
    prompt: "Revisa <SECRET_API_KEY>", pair: { providerId: provider.id, model: "modelo-simulado" },
  }, counterFor);
  const [user] = history.getMaskedMessages(chatId);
  expect(user?.content).toBe("Revisa <SECRET_API_KEY>");
  const expected = "Revisa <SECRET_API_KEY> (resumen: <SECRET_API_KEY>)";
  expect.soft(user?.optimizedContent === expected).toBe(true);
  expect.soft(sent.prompt === expected).toBe(true);
  expect.soft((await readFile(join(directory, "aura.sqlite"))).includes(Buffer.from(otherKey))).toBe(false);
  agent.assertNoPendingInterceptors();
});

it("si falta la clave seleccionada, detiene el envío antes de guardar u optimizar", async () => {
  const { history, chatId } = await openChat();
  const optimize = vi.fn();
  agent.enableCallHistory();
  const result = await sendConversation({
    history, chatId, provider, model: "modelo-simulado", text: "Revisa credencial-ficticia-ajena",
    readChatApiKeys: async () => new Map([["otro", "credencial-ficticia-ajena"]]), optimize, counterFor,
  });

  expect(result).toEqual({ ok: false, message: "No se pudo autenticar la petición al proveedor." });
  expect(history.getMaskedMessages(chatId)).toEqual([]);
  expect(optimize).not.toHaveBeenCalled();
  expect(agent.getCallHistory()?.calls() ?? []).toEqual([]);
});
