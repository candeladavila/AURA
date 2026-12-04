import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import * as view from "./conversationView";

const originalDispatcher = getGlobalDispatcher();
let directory: string;
let provider: MockAgent;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-vista-chat-"));
  provider = new MockAgent();
  provider.disableNetConnect();
  setGlobalDispatcher(provider);
});

afterEach(async () => {
  await deactivate();
  setGlobalDispatcher(originalDispatcher);
  await provider.close();
  await rm(directory, { recursive: true, force: true });
});

it("muestra el error del proveedor en la vista sin mostrar la respuesta del fallo", async () => {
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
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(503, { choices: [{ message: { content: "No debe mostrarse" } }] });

  const run: unknown = Reflect.get(view, "handleConversationMessage");
  expect(run).toBeTypeOf("function");
  if (typeof run !== "function") throw new Error("La vista de conversación no está disponible.");
  await run({ type: "send", text: "Hola" }, {
    history, chatId: chat.id, model: "modelo-simulado",
    provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
    credentials: { getApiKey: async () => "clave-ficticia" }, postMessage,
  });

  expect(postMessage).toHaveBeenCalledWith({ type: "error", message: "El proveedor no devolvió una respuesta válida." });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("No debe mostrarse");
  provider.assertNoPendingInterceptors();
});

it("registra un comando para abrir la conversación", () => {
  const registerCommand = vi.fn(() => ({ dispose() {} }));
  const register: unknown = Reflect.get(view, "registerConversationView");
  expect(register).toBeTypeOf("function");
  if (typeof register !== "function") throw new Error("La vista de conversación no está registrada.");
  register({ registerCommand }, {});
  expect(registerCommand).toHaveBeenCalledWith("aura.chat.open", expect.any(Function));
});

it("abre la vista y comunica a la webview el error de un envío", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "",
    postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => Promise<void>) => { receive = listener; return { dispose() {} }; },
  };
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(503, { choices: [{ message: { content: "No debe mostrarse" } }] });
  const open: unknown = Reflect.get(view, "openConversation");
  expect(open).toBeTypeOf("function");
  if (typeof open !== "function") throw new Error("No se puede abrir la conversación.");
  await open({
    history, model: "modelo-simulado", webview,
    provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
    credentials: { getApiKey: async () => "clave-ficticia" },
  });
  expect(webview.html).toContain("Reintentar");
  expect(receive).toBeTypeOf("function");
  await receive?.({ type: "send", text: "Hola" });
  expect(postMessage).toHaveBeenCalledWith({ type: "error", message: "El proveedor no devolvió una respuesta válida." });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("No debe mostrarse");
  provider.assertNoPendingInterceptors();
});

it("abre la conversación con un proveedor y modelo configurados", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "", postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => Promise<void>) => { receive = listener; return { dispose() {} }; },
  };
  const open: unknown = Reflect.get(view, "openConfiguredConversation");
  expect(open).toBeTypeOf("function");
  if (typeof open !== "function") throw new Error("No se puede abrir el chat configurado.");
  await open({
    history, credentials: { getApiKey: async () => "clave-ficticia" },
    providers: [{ id: "openai", name: "OpenAI", models: ["modelo-simulado"] }],
    select: async (items: Array<{ label: string }>) => items[0],
    createWebview: () => webview,
    showError: vi.fn(),
    endpoints: { openai: "https://proveedor.invalid/chat" },
  });
  provider.get("https://proveedor.invalid").intercept({
    path: "/chat", method: "POST",
    body: JSON.stringify({ model: "modelo-simulado", messages: [{ role: "user", content: "Hola" }] }),
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive?.({ type: "send", text: "Hola" });
  expect(postMessage).toHaveBeenCalledWith({ type: "reply", text: "Respuesta" });
  expect(webview.html).toContain("AURA CHAT");
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("clave-ficticia");
  expect(webview.html).not.toContain("clave-ficticia");
  provider.assertNoPendingInterceptors();
});

it("informa de que falta un proveedor compatible sin abrir la vista", async () => {
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: { get: async () => undefined, store: async () => {}, delete: async () => {} },
  });
  const showError = vi.fn();
  const createWebview = vi.fn(() => ({
    html: "", postMessage: async () => true,
    onDidReceiveMessage: () => ({ dispose() {} }),
  }));
  await view.openConfiguredConversation({
    history, credentials: { getApiKey: async () => undefined }, providers: [],
    select: async () => undefined, createWebview, showError,
  });
  expect(showError).toHaveBeenCalledWith("Configura un proveedor compatible antes de iniciar un chat.");
  expect(createWebview).not.toHaveBeenCalled();
});

it("reintenta el envío fallido sin guardar de nuevo el prompt", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "", postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => Promise<void>) => { receive = listener; return { dispose() {} }; },
  };
  const open: unknown = Reflect.get(view, "openConversation");
  if (typeof open !== "function") throw new Error("No se puede abrir la conversación.");
  await open({ history, model: "modelo-simulado", webview,
    provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
    credentials: { getApiKey: async () => "clave-ficticia" } });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive?.({ type: "send", text: "Hola" });
  await receive?.({ type: "retry" });

  const chat = history.listChats()[0];
  expect(chat).toBeDefined();
  if (!chat) throw new Error("No se creó el chat.");
  expect((await history.getMessagesForDisplay(chat.id)).map(({ role, content }) => ({ role, content })))
    .toEqual([{ role: "user", content: "Hola" }, { role: "assistant", content: "Respuesta" }]);
  expect(postMessage).toHaveBeenCalledWith({ type: "reply", text: "Respuesta" });
  provider.assertNoPendingInterceptors();
});

it("no ofrece reintento si no se pudo guardar el prompt", async () => {
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async () => undefined,
      store: async () => { throw new Error("fallo ficticio"); },
      delete: async () => {},
    },
  });
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "", postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => Promise<void>) => { receive = listener; return { dispose() {} }; },
  };
  await view.openConversation({ history, model: "modelo-simulado", webview,
    provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
    credentials: { getApiKey: async () => "clave-ficticia" } });
  await receive?.({ type: "send", text: "Hola" });
  expect(postMessage).toHaveBeenCalledWith({ type: "error", message: "No se pudo completar la petición.", canRetry: false });
});

it("HU10-T04: acompaña la respuesta con el informe de detecciones sin el valor original", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T15:30:00.000Z"));
  try {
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
    const fakeSecret = "AKIA" + "EXAMPLE000000000";
    let marker = "";
    provider.get("https://proveedor.invalid").intercept({
      path: "/chat", method: "POST",
      body: (body) => { marker = /<SECRET_[^>]+>/.exec(body)?.[0] ?? ""; return true; },
    }).reply(200, { choices: [{ message: { content: "Usa variables de entorno." } }] });
    const postMessage = vi.fn(async (_message: unknown) => true);

    await view.handleConversationMessage({ type: "send", text: `Revisa:\nAWS=${fakeSecret}` }, {
      history, chatId: chat.id, model: "modelo-simulado",
      provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
      credentials: { getApiKey: async () => "clave-ficticia" }, postMessage,
    });

    expect(marker).toMatch(/^<SECRET_[0-9a-f-]{36}_1>$/);
    expect(postMessage).toHaveBeenCalledWith({
      type: "reply",
      text: "Usa variables de entorno.",
      report: {
        requestId: marker.slice("<SECRET_".length, -"_1>".length),
        recoverableUntil: "2027-01-01T15:30:00.000Z",
        detections: [{
          type: "aws-access-key-id",
          typeLabel: "ID de clave de acceso de AWS",
          location: { line: 2, column: 5 },
          marker,
        }],
      },
    });
    expect(JSON.stringify(postMessage.mock.calls)).not.toContain(fakeSecret);
    provider.assertNoPendingInterceptors();
  } finally {
    vi.useRealTimers();
  }
});

it("HU10-T04: acompaña con el informe la respuesta de un reintento", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "", postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => Promise<void>) => { receive = listener; return { dispose() {} }; },
  };
  await view.openConversation({ history, model: "modelo-simulado", webview,
    provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
    credentials: { getApiKey: async () => "clave-ficticia" } });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  const fakeSecret = "AKIA" + "EXAMPLE000000000";

  await receive?.({ type: "send", text: `AWS=${fakeSecret}` });
  await receive?.({ type: "retry" });

  expect(postMessage).toHaveBeenLastCalledWith({
    type: "reply", text: "Respuesta",
    report: expect.objectContaining({
      detections: [expect.objectContaining({ type: "aws-access-key-id", location: { line: 1, column: 5 } })],
    }),
  });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain(fakeSecret);
  provider.assertNoPendingInterceptors();
});
