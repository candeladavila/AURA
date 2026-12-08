import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import type { MaskedText } from "../masking/mask-secrets";
import type { OptimizationInput, OptimizationResult } from "../optimization/optimizePrompt";
import { createKnnLevel } from "../routing/knnLevel";
import { OLLAMA_URL } from "../routing/ollamaDecide";
import { createRouterFromSettings } from "../routing/routerFromSettings";
import { sendConversation, type Route } from "./conversation";
import { resolveAutoPair, type RoutingLevel } from "./pairChooser";

// Contrato de HU05-T02 y HU12-T02 en el flujo de envío (docs/hu05-modulo-optimizacion.md#acuerdo-con-hu12-t02):
// enmascarar y guardar → enrutar con el original enmascarado → optimizar para la pareja elegida → enviar.

const manualOrigin = "https://manual.invalid";
const routedOrigin = "https://enrutado.invalid";
const manual = { id: "manual", chatCompletionsUrl: `${manualOrigin}/chat` };
const routed = { id: "enrutado", chatCompletionsUrl: `${routedOrigin}/chat` };
const fakeSecret = "AKIA" + "EXAMPLE000000000";
const originalDispatcher = getGlobalDispatcher();
let directory: string;
let agent: MockAgent;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-enrutado-"));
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
  const secrets = new Map<string, string>();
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

/** Intercepta el envío a un origen y guarda lo que recibió el proveedor. */
function capture(origin: string, status = 200) {
  const sent = { model: "", prompt: "", authorization: "" };
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => {
      const parsed = JSON.parse(body) as { model: string; messages: { content: string }[] };
      sent.model = parsed.model;
      sent.prompt = parsed.messages[0]?.content ?? "";
      return true;
    },
    headers: (headers) => { sent.authorization = String(headers.authorization ?? headers.Authorization ?? ""); return true; },
  }).reply(status, { choices: [{ message: { content: "Respuesta" } }] });
  return sent;
}

const readChatApiKeys = async () => new Map([[manual.id, "clave-manual-ficticia"], [routed.id, "clave-enrutada-ficticia"]]);
const counterFor = () => undefined;
const optimizeWithSuffix = vi.fn(async (input: OptimizationInput): Promise<OptimizationResult> => ({
  status: "optimized", original: input.prompt, optimized: `${input.prompt} (optimizado)` as MaskedText,
  tokens: { before: 10, after: 8, counterId: "simulado", estimate: true },
}));

describe("decisión, degradación y privacidad del modo Auto (HU12-T03)", () => {
  const manualPair = { providerId: manual.id, model: "modelo-manual" };
  const high = { providerId: "groq", model: "openai/gpt-oss-120b" };
  const economical = { providerId: "groq", model: "openai/gpt-oss-20b" };
  const localAnswer = { depuracion: 0.97, abstencion: 0.03 };
  const scenarios: {
    name: string;
    query: string;
    expected: typeof manualPair;
    level?: RoutingLevel;
    scores?: Record<string, number>;
    offline?: boolean;
  }[] = [
    { name: "depuración", query: "El servidor falla al cerrar una sesión.", expected: high, level: 0 },
    { name: "implementación", query: "Crea un conversor de fechas a UTC.", expected: high, level: 0 },
    { name: "pruebas", query: "Añade cobertura para una sesión caducada.", expected: economical, level: 0 },
    { name: "explicación", query: "Describe el intercambio de claves.", expected: economical, level: 0 },
    { name: "degradación a KNN", query: "¿Por qué responde 502 el servidor?", expected: high, level: 1 },
    { name: "consulta mixta sin LLM", query: "Explica el error de conexión.", expected: manualPair },
    { name: "consulta ambigua sin LLM", query: "¿Puedes ayudarme con esto?", expected: manualPair },
    { name: "degradación al LLM local", query: "El servidor devuelve 502 al iniciar.", expected: high, level: 2, scores: localAnswer },
    { name: "LLM por debajo del umbral", query: "La conexión se interrumpe al iniciar.", expected: manualPair, scores: { depuracion: 0.94, abstencion: 0.06 } },
    { name: "LLM que se abstiene", query: "Mira lo de ayer.", expected: manualPair, scores: { depuracion: 0.02, abstencion: 0.98 } },
    { name: "Ollama no disponible", query: "La aplicación devuelve 503.", expected: manualPair, offline: true },
  ];

  it.each(scenarios)("$name: envía el prompt enmascarado a la pareja esperada", async ({ query, expected, level, scores, offline }) => {
    const { history, chatId } = await openChat();
    const provider = expected.providerId === manual.id ? manual : { ...routed, id: "groq" };
    const sent = capture(new URL(provider.chatCompletionsUrl).origin);
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      if (offline) throw new TypeError("Ollama no disponible");
      return Response.json({ answers: { categoria: { probabilities: scores } } });
    });
    const level1 = createKnnLevel({
      references: [
        { text: "Diagnóstico de respuestas 5xx", category: "depuracion" },
        { text: "Descripción de conceptos", category: "explicacion" },
      ],
      embed: async (text) => {
        if (text.startsWith("Diagnóstico") || text.includes("502 el servidor")) return [1, 0];
        if (text.startsWith("Descripción")) return [0, 1];
        return [1, 1];
      },
    });
    const choose = vi.fn(createRouterFromSettings({
      read: (key) => key === "experimental" ? true : scores || offline ? "modelo-local-ficticio" : "",
      fetch,
      level1,
    }));
    const route: Route = async (prompt) => {
      const { pair, level: chosenLevel } = await resolveAutoPair(choose, prompt, [manualPair, high, economical], manualPair);
      return {
        provider: pair.providerId === manual.id ? manual : { ...routed, id: "groq" },
        model: pair.model,
        ...(chosenLevel !== undefined ? { level: chosenLevel } : {}),
      };
    };

    const result = await sendConversation({
      history, chatId, text: `${query} AWS=${fakeSecret}`, model: manualPair.model, provider: manual,
      readChatApiKeys: async () => new Map([[manual.id, "clave-manual-ficticia"], ["groq", "clave-groq-ficticia"]]),
      route, counterFor,
    });

    expect(result).toStrictEqual({
      ok: true, reply: "Respuesta", routed: { ...expected, ...(level !== undefined ? { level } : {}) },
    });
    expect(choose).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/ AWS=<SECRET_[^>]+>$/), [manualPair, high, economical]);
    const classified = choose.mock.calls[0]?.[0];
    expect(classified).not.toContain(fakeSecret);
    expect(sent.prompt).toBe(classified);
    expect(sent.model).toBe(expected.model);
    expect(fetch).toHaveBeenCalledTimes(scores || offline ? 1 : 0);
    if (scores || offline) {
      const [url, options] = fetch.mock.calls[0] ?? [];
      expect(url).toBe(OLLAMA_URL);
      expect(JSON.parse(String(options?.body)).state).toBe(classified);
    }
    agent.assertNoPendingInterceptors();
  });
});

describe("contrato del enrutador en el flujo de envío (HU05-T02 ↔ HU12-T02)", () => {
  it("enruta con el original enmascarado ya guardado, optimiza para la pareja elegida y la envía a ella", async () => {
    const { history, chatId } = await openChat();
    const sent = capture(routedOrigin);
    optimizeWithSuffix.mockClear();
    const route = vi.fn<Route>(async (masked) => {
      expect(history.getMaskedMessages(chatId).map(({ content }) => content)).toEqual([masked]);
      return { provider: routed, model: "modelo-enrutado", level: 1 };
    });

    const result = await sendConversation({
      history, chatId, text: `Revisa AWS=${fakeSecret}`, model: "modelo-manual", provider: manual, readChatApiKeys,
      route, optimize: optimizeWithSuffix, counterFor,
    });

    const [user] = history.getMaskedMessages(chatId);
    expect(route).toHaveBeenCalledExactlyOnceWith(user?.content);
    expect(user?.content).toMatch(/^Revisa AWS=<SECRET_[^>]+>$/);
    expect(optimizeWithSuffix).toHaveBeenCalledExactlyOnceWith(
      { prompt: user?.content, pair: { providerId: "enrutado", model: "modelo-enrutado" } }, counterFor,
    );
    expect(sent).toEqual({
      model: "modelo-enrutado", prompt: `${user?.content} (optimizado)`, authorization: "Bearer clave-enrutada-ficticia",
    });
    expect(result).toEqual({ ok: true, reply: "Respuesta", routed: { providerId: "enrutado", model: "modelo-enrutado", level: 1 } });
    agent.assertNoPendingInterceptors();
  });

  it("si el enrutador no elige otra pareja, envía a la manual e indica que no decidió ningún nivel", async () => {
    const { history, chatId } = await openChat();
    const sent = capture(manualOrigin);

    const result = await sendConversation({
      history, chatId, text: "Hola", model: "modelo-manual", provider: manual, readChatApiKeys,
      route: async () => ({ provider: manual, model: "modelo-manual" }), counterFor,
    });

    expect(sent.model).toBe("modelo-manual");
    expect(result).toEqual({ ok: true, reply: "Respuesta", routed: { providerId: "manual", model: "modelo-manual" } });
  });

  it("si el enrutado falla, envía a la pareja manual", async () => {
    const { history, chatId } = await openChat();
    const sent = capture(manualOrigin);

    const result = await sendConversation({
      history, chatId, text: "Hola", model: "modelo-manual", provider: manual, readChatApiKeys,
      route: async () => { throw new Error("fallo del enrutador"); }, counterFor,
    });

    expect(sent.authorization).toBe("Bearer clave-manual-ficticia");
    expect(result).toEqual({ ok: true, reply: "Respuesta", routed: { providerId: "manual", model: "modelo-manual" } });
  });

  it("al reintentar vuelve a enrutar con el mismo original enmascarado, sin duplicarlo", async () => {
    const { history, chatId } = await openChat();
    capture(routedOrigin, 503);
    let prepared: Parameters<NonNullable<Parameters<typeof sendConversation>[0]["onPrepared"]>>[0] | undefined;
    const route = vi.fn<Route>(async () => ({ provider: routed, model: "modelo-enrutado", level: 0 }));
    const first = await sendConversation({
      history, chatId, text: `Revisa AWS=${fakeSecret}`, model: "modelo-manual", provider: manual, readChatApiKeys,
      route, counterFor, onPrepared: (prompt) => { prepared = prompt; },
    });
    expect(first.ok).toBe(false);
    const sent = capture(manualOrigin);
    route.mockImplementation(async () => ({ provider: manual, model: "modelo-manual" }));

    const retried = await sendConversation({
      history, chatId, text: "", model: "modelo-manual", provider: manual, readChatApiKeys, route, counterFor,
      ...(prepared ? { preparedPrompt: prepared } : {}),
    });

    const messages = history.getMaskedMessages(chatId);
    expect(messages.filter(({ role }) => role === "user")).toHaveLength(1);
    expect(route).toHaveBeenCalledTimes(2);
    expect(route).toHaveBeenLastCalledWith(messages[0]?.content);
    expect(sent.prompt).toBe(messages[0]?.content);
    expect(retried.ok).toBe(true);
  });

  it("si falta la clave del proveedor elegido, devuelve el error de autenticación y conserva el prompt", async () => {
    const { history, chatId } = await openChat();
    let prepared = false;

    const result = await sendConversation({
      history, chatId, text: "Hola", model: "modelo-manual", provider: manual,
      readChatApiKeys: async () => new Map([[manual.id, "clave-manual-ficticia"]]),
      route: async () => ({ provider: routed, model: "modelo-enrutado", level: 2 }), counterFor,
      onPrepared: () => { prepared = true; },
    });

    expect(result).toEqual({ ok: false, message: "No se pudo autenticar la petición al proveedor." });
    expect(prepared).toBe(true);
    expect(history.getMaskedMessages(chatId)).toHaveLength(1);
  });
});

describe("pareja registrada en el historial (HU12-T02, RF-15)", () => {
  it("registra la pareja elegida por el enrutador y el nivel que decidió", async () => {
    const { history, chatId } = await openChat();
    capture(routedOrigin);

    await sendConversation({
      history, chatId, text: "Hola", model: "modelo-manual", provider: manual, readChatApiKeys,
      route: async () => ({ provider: routed, model: "modelo-enrutado", level: 2 }), counterFor,
    });

    const requestId = history.getMaskedMessages(chatId)[0]?.requestId ?? "";
    expect(history.getSentPair(chatId, requestId)).toEqual({ providerId: "enrutado", model: "modelo-enrutado", level: 2 });
  });

  it("registra la pareja manual, sin nivel, en un envío manual", async () => {
    const { history, chatId } = await openChat();
    capture(manualOrigin);

    await sendConversation({ history, chatId, text: "Hola", model: "modelo-manual", provider: manual, readChatApiKeys, counterFor });

    const requestId = history.getMaskedMessages(chatId)[0]?.requestId ?? "";
    expect(history.getSentPair(chatId, requestId)).toStrictEqual({ providerId: "manual", model: "modelo-manual" });
  });
});
