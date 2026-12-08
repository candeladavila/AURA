import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Memento } from "vscode";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import type { ProviderView } from "../providers/providersService";
import { ChatSelections } from "./chatSelections";
import * as view from "./conversationView";
import type { ChoosePair } from "./pairChooser";
import { parseSelectorMessage } from "./selectorMessages";

// HU12-T02: modo Auto en la conversación (diseño de HU07, «Modo automático» y «Enganche del modo automático»).

const originalDispatcher = getGlobalDispatcher();
let directory: string;
let agent: MockAgent;

const manual: ProviderView = { id: "manual", name: "Manual", models: ["modelo-m"], status: "valid", maskedApiKey: "••••••••a1b2" };
const other: ProviderView = { id: "otro", name: "Otro", models: ["modelo-o"], status: "valid", maskedApiKey: "••••••••c3d4" };
const broken: ProviderView = { id: "roto", name: "Roto", models: ["modelo-r"], status: "invalid", maskedApiKey: "••••••••e5f6" };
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

async function openSession(choosePair?: ChoosePair) {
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
  const providers = [manual, other, broken];
  const postMessage = vi.fn(async (_message: unknown) => true);
  const session: view.ConversationSession = {
    history, chatId: chat.id, postMessage,
    providers: {
      listProviders: async () => providers.map((item) => ({ ...item, models: [...item.models] })),
      listCatalog: async () => providers.map(({ id, name, models }) => ({ id, name, models: [...models] })),
      readChatApiKeys: async () => new Map(providers.map(({ id }) => [id, `clave-${id}-ficticia`] as const)),
    },
    chatEndpoints: endpoints,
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
