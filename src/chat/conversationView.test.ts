import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { SecretStorageCredentialStore } from "../credentials/secretStorageCredentialStore";
import { ProvidersService } from "../providers/providersService";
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
  vi.restoreAllMocks();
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
    catalog: [{ id: "openai", chat: { url: "https://proveedor.invalid/chat", protocol: "chat-completions" } }],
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
    history, credentials: { getApiKey: async () => undefined }, providers: [], catalog: [],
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

it("envía el prompt enmascarado con el proveedor y el modelo elegidos en la conversación", async () => {
  const secrets = new Map<string, string>();
  const secretStorage = {
    get: async (id: string) => secrets.get(id),
    store: async (id: string, value: string) => { secrets.set(id, value); },
    delete: async (id: string) => { secrets.delete(id); },
  };
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: secretStorage,
  });
  const credentials = new SecretStorageCredentialStore(secretStorage);
  const service = new ProvidersService(
    { get: <T>(_name: string, fallback?: T) => fallback, update: async () => {} },
    credentials, async () => ({ ok: true }),
  );
  const catalog = await service.listCatalog();
  let receive: ((message: unknown) => unknown) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "", postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => unknown) => {
      receive = listener;
      return { dispose() {} };
    },
  };
  const key = "credencial-ficticia-de-la-conversacion";
  const originalSecret = "AKIA" + "EXAMPLE000000000";
  await credentials.saveApiKey("openai", "otra-clave-ficticia");
  await credentials.saveApiKey("anthropic", key);
  const getApiKey = vi.spyOn(credentials, "getApiKey");
  const logMethods = ["debug", "error", "info", "log", "warn"] as const;
  const diagnostics = logMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  const selectedModel = "claude-haiku-4-5-20251001";
  await view.openConfiguredConversation({
    history, credentials, catalog,
    providers: catalog.filter(({ id }) => id === "openai" || id === "anthropic"),
    select: async (items) => items.find(({ providerId, model }) => providerId === "anthropic" && model === selectedModel),
    createWebview: () => webview,
    showError: vi.fn(),
  });

  const request = () => provider.get("https://api.anthropic.com").intercept({
    path: "/v1/messages", method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: (body) => {
      const { model, messages } = JSON.parse(body);
      return model === selectedModel && /^Revisa <SECRET_[^>]+>$/.test(messages?.[0]?.content)
        && !body.includes(originalSecret) && !body.includes(key);
    },
  });
  request().reply(200, { content: [{ type: "text", text: "Respuesta de Anthropic" }] });
  request().reply(401, { message: key });
  request().replyWithError(new Error(key));
  request().reply(200, { content: [{ type: "text", text: { key } }] });
  expect(receive).toBeTypeOf("function");
  for (let attempt = 0; attempt < 4; attempt++) {
    await receive?.({ type: "send", text: "Revisa " + originalSecret, providerId: "openai", model: "gpt-4.1" });
  }
  expect(getApiKey.mock.calls).toEqual(Array.from({ length: 4 }, () => ["anthropic"]));
  expect(postMessage.mock.calls.map(([message]) => message)).toEqual([
    { type: "reply", text: "Respuesta de Anthropic" },
    { type: "error", message: "No se pudo autenticar la petición al proveedor." },
    { type: "error", message: "No se pudo conectar con el proveedor." },
    { type: "error", message: "El proveedor no devolvió una respuesta válida." },
  ]);
  expect(webview.html).not.toContain(key);
  expect(JSON.stringify(postMessage.mock.calls).includes(key)).toBe(false);
  const logged = inspect(diagnostics.flatMap(({ mock }) => mock.calls), { depth: null, showHidden: true });
  expect(logged.includes(key)).toBe(false);
  provider.assertNoPendingInterceptors();
});
