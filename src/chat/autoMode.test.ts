import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Memento } from "vscode";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import type { ProviderView } from "../providers/providersService";
import { createKnnLevel } from "../routing/knnLevel";
import { OLLAMA_URL } from "../routing/ollamaDecide";
import { createRouterFromSettings } from "../routing/routerFromSettings";
import { ChatSelections } from "./chatSelections";
import * as view from "./conversationView";
import type { ChoosePair, RoutingLevel } from "./pairChooser";
import { parseSelectorMessage } from "./selectorMessages";

// HU12-T02: modo Auto en la conversación (diseño de HU07, «Modo automático» y «Enganche del modo automático»).

const originalDispatcher = getGlobalDispatcher();
let directory: string;
let agent: MockAgent;

const manual: ProviderView = { id: "manual", name: "Manual", models: ["modelo-m"], status: "valid", maskedApiKey: "••••••••a1b2" };
const other: ProviderView = { id: "otro", name: "Otro", models: ["modelo-o"], status: "valid", maskedApiKey: "••••••••c3d4" };
const broken: ProviderView = { id: "roto", name: "Roto", models: ["modelo-r"], status: "invalid", maskedApiKey: "••••••••e5f6" };
const groq: ProviderView = {
  id: "groq", name: "Groq", models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
  status: "valid", maskedApiKey: "••••••••f00d",
};
const endpoints = { manual: "https://manual.invalid/chat", otro: "https://otro.invalid/chat", roto: "https://roto.invalid/chat" };
const fakeSecret = "AKIA" + "EXAMPLE000000000";

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-modo-auto-"));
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

function memoryState(): Pick<Memento, "get" | "update"> {
  const values = new Map<string, unknown>();
  return {
    get<T>(key: string, fallback?: T): T | undefined { return (values.get(key) as T | undefined) ?? fallback; },
    update: async (key: string, value: unknown) => { values.set(key, structuredClone(value)); },
  } as Pick<Memento, "get" | "update">;
}

async function openSession(
  choosePair?: ChoosePair,
  providers = [manual, other, broken],
  chatEndpoints: Record<string, string> = endpoints,
) {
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
  const postMessage = vi.fn(async (_message: unknown) => true);
  const session: view.ConversationSession = {
    history, chatId: chat.id, postMessage,
    providers: {
      listProviders: async () => providers.map((item) => ({ ...item, models: [...item.models] })),
      listCatalog: async () => providers.map(({ id, name, models }) => ({ id, name, models: [...models] })),
      readChatApiKeys: async () => new Map(providers.map(({ id }) => [id, `clave-${id}-ficticia`] as const)),
    },
    chatEndpoints,
    selections: new ChatSelections(memoryState()),
    openProviders: vi.fn(),
    ...(choosePair ? { choosePair } : {}),
  };
  return { history, chatId: chat.id, session, postMessage };
}

function answer(origin: string, status = 200) {
  const sent = { model: "", body: "" };
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => { sent.body = body; sent.model = (JSON.parse(body) as { model: string }).model; return true; },
  }).reply(status, { choices: [{ message: { content: "Respuesta" } }] });
  return sent;
}

const sendAuto = { type: "send", text: `Revisa AWS=${fakeSecret}`, providerId: "manual", model: "modelo-m", mode: "auto" };

describe("modo Auto en la conversación (HU12-T02)", () => {
  it("la webview puede pedir el modo Auto al enviar y al reintentar", () => {
    expect(parseSelectorMessage(sendAuto)).toEqual({ ...sendAuto });
    expect(parseSelectorMessage({ type: "retry", providerId: "manual", model: "modelo-m", mode: "auto" }))
      .toEqual({ type: "retry", providerId: "manual", model: "modelo-m", mode: "auto" });
    expect(parseSelectorMessage({ ...sendAuto, mode: "otro" })).toEqual({ ...sendAuto, mode: undefined });
  });

  it("con enrutador, al cargar ofrece el modo Auto activado", async () => {
    const { session, postMessage } = await openSession(async () => undefined);

    await view.handleConversationMessage({ type: "ready" }, session);

    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "selection", auto: { enabled: true } }));
  });

  it("en modo Auto envía a la pareja que elige el enrutador e indica cuál es y qué nivel decidió", async () => {
    const choosePair = vi.fn<ChoosePair>(async () => ({ providerId: "otro", model: "modelo-o", level: 0 }));
    const { history, chatId, session, postMessage } = await openSession(choosePair);
    const sent = answer("https://otro.invalid");

    await view.handleConversationMessage(sendAuto, session);

    const [user] = history.getMaskedMessages(chatId);
    expect(choosePair).toHaveBeenCalledExactlyOnceWith(user?.content, [
      { providerId: "manual", model: "modelo-m" }, { providerId: "otro", model: "modelo-o" },
    ]);
    expect(sent.model).toBe("modelo-o");
    expect(sent.body).not.toContain(fakeSecret);
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "reply", text: "Respuesta", routed: { providerName: "Otro", model: "modelo-o", level: 0 },
    }));
    agent.assertNoPendingInterceptors();
  });

  it("en modo Auto, si el enrutador no decide, envía a la pareja manual y lo indica", async () => {
    const { session, postMessage } = await openSession(async () => undefined);
    const sent = answer("https://manual.invalid");

    await view.handleConversationMessage(sendAuto, session);

    expect(sent.model).toBe("modelo-m");
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "reply", text: "Respuesta", routed: { providerName: "Manual", model: "modelo-m" },
    }));
  });

  it("en modo manual no consulta al enrutador ni indica la pareja", async () => {
    const choosePair = vi.fn<ChoosePair>(async () => ({ providerId: "otro", model: "modelo-o", level: 0 }));
    const { session, postMessage } = await openSession(choosePair);
    answer("https://manual.invalid");

    await view.handleConversationMessage({ ...sendAuto, mode: undefined }, session);

    expect(choosePair).not.toHaveBeenCalled();
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "reply", text: "Respuesta" }));
    expect(postMessage.mock.lastCall?.[0]).not.toHaveProperty("routed");
  });

  it("al reintentar en modo Auto vuelve a consultar al enrutador", async () => {
    const choosePair = vi.fn<ChoosePair>(async () => ({ providerId: "otro", model: "modelo-o", level: 1 }));
    const { session, postMessage } = await openSession(choosePair);
    answer("https://otro.invalid", 503);
    await view.handleConversationMessage(sendAuto, session);
    choosePair.mockImplementation(async () => undefined);
    const sent = answer("https://manual.invalid");

    await view.handleConversationMessage({ type: "retry", providerId: "manual", model: "modelo-m", mode: "auto" }, session);

    expect(choosePair).toHaveBeenCalledTimes(2);
    expect(sent.model).toBe("modelo-m");
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "reply", routed: { providerName: "Manual", model: "modelo-m" } }));
  });
});

describe("modo Auto con el ajuste experimental desactivado (#122)", () => {
  const reason = "Experimental: actívalo en Ajustes (aura.routing.experimental).";

  it("ofrece el modo Auto desactivado, con el motivo, si el ajuste está desactivado", async () => {
    const { session, postMessage } = await openSession(async () => undefined);

    await view.handleConversationMessage({ type: "ready" }, { ...session, isAutoEnabled: () => false });

    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "selection", auto: { enabled: false, reason } }));
  });

  it("ofrece el modo Auto activado si el ajuste está activado", async () => {
    const { session, postMessage } = await openSession(async () => undefined);

    await view.handleConversationMessage({ type: "ready" }, { ...session, isAutoEnabled: () => true });

    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "selection", auto: { enabled: true } }));
  });

  it("si llega un envío en modo Auto con el ajuste desactivado, lo trata como manual", async () => {
    const choosePair = vi.fn<ChoosePair>(async () => ({ providerId: "otro", model: "modelo-o", level: 0 }));
    const { session, postMessage } = await openSession(choosePair);
    const sent = answer("https://manual.invalid");

    await view.handleConversationMessage(sendAuto, { ...session, isAutoEnabled: () => false });

    expect(choosePair).not.toHaveBeenCalled();
    expect(sent.model).toBe("modelo-m");
    expect(postMessage.mock.lastCall?.[0]).not.toHaveProperty("routed");
  });
});

describe("decisión, degradación y privacidad del modo Auto (HU12-T03)", () => {
  it("descarta una pareja sin destino y conserva la selección manual", async () => {
    const unavailable = { providerId: other.id, model: "modelo-o", level: 0 } as const;
    const choose = vi.fn<ChoosePair>(async () => unavailable);
    const { session, postMessage } = await openSession(choose, [manual, other], { manual: endpoints.manual });
    const sent = answer("https://manual.invalid");

    await view.handleConversationMessage(sendAuto, session);

    expect(choose).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("<SECRET_"), [
      { providerId: manual.id, model: "modelo-m" },
    ]);
    expect(sent.model).toBe("modelo-m");
    expect(sent.body).not.toContain(fakeSecret);
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "reply", routed: { providerName: "Manual", model: "modelo-m" },
    }));
    agent.assertNoPendingInterceptors();
  });

  const manualPair = { providerId: manual.id, model: "modelo-m" };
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
    const { session, postMessage } = await openSession(choose, [manual, groq, broken], {
      ...endpoints, groq: "https://groq.invalid/chat",
    });
    const destination = expected.providerId === manual.id ? "https://manual.invalid" : "https://groq.invalid";
    const sent = answer(destination);

    await view.handleConversationMessage({ ...sendAuto, text: `${query} AWS=${fakeSecret}` }, session);

    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
      type: "reply", text: "Respuesta", routed: {
        providerName: expected.providerId === manual.id ? manual.name : groq.name,
        model: expected.model, ...(level !== undefined ? { level } : {}),
      },
    }));
    expect(choose).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/ AWS=<SECRET_[^>]+>$/), [manualPair, high, economical]);
    const classified = choose.mock.calls[0]?.[0];
    expect(classified).not.toContain(fakeSecret);
    expect(JSON.parse(sent.body).messages[0].content).toBe(classified);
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
