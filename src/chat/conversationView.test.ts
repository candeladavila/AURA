import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import type { Memento, WebviewViewProvider } from "vscode";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CredentialStoreUnavailableError } from "../credentials/credentialStore";
import { SecretStorageCredentialStore } from "../credentials/secretStorageCredentialStore";
import { activate, deactivate, registerChatSidebar } from "../extension";
import { maskSecrets, type MaskedText } from "../masking/mask-secrets";
import type { OptimizationResult, optimizePrompt } from "../optimization/optimizePrompt";
import { ProvidersService, type CatalogEntry, type ProviderView } from "../providers/providersService";
import { ChatSelections } from "./chatSelections";
import * as view from "./conversationView";

const originalDispatcher = getGlobalDispatcher();
let directory: string;
let provider: MockAgent;

const simulated: ProviderView = {
  id: "simulado", name: "Simulado", models: ["modelo-simulado"], status: "valid", maskedApiKey: "••••••••a1b2",
};
const endpoints = { simulado: "https://proveedor.invalid/chat" };
const auto = { enabled: false, reason: "Disponible próximamente" };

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

function memoryState(): Pick<Memento, "get" | "update"> {
  const values = new Map<string, unknown>();
  return {
    get<T>(key: string, fallback?: T): T | undefined {
      return (values.get(key) as T | undefined) ?? fallback;
    },
    update: async (key: string, value: unknown) => { values.set(key, structuredClone(value)); },
  } as Pick<Memento, "get" | "update">;
}

async function activateWithSecrets(secrets = new Map<string, string>()) {
  return activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
}

function fakeWebview() {
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async (_message: unknown) => true);
  const webview = {
    html: "", postMessage,
    onDidReceiveMessage: (listener: (message: unknown) => Promise<void>) => { receive = listener; return { dispose() {} }; },
  };
  return { webview, postMessage, receive: async (message: unknown) => { await receive?.(message); } };
}

function conversationDeps(
  providers: ProviderView[],
  chatEndpoints: Record<string, string> = endpoints,
  catalog: CatalogEntry[] = providers.map(({ id, name, models }) => ({ id, name, models: [...models] })),
) {
  return {
    providers: {
      listProviders: async () => providers.map((item) => ({ ...item, models: [...item.models] })),
      listCatalog: async () => catalog.map((item) => ({ ...item, models: [...item.models] })),
      readChatApiKeys: async () => new Map(
        providers.filter(({ maskedApiKey }) => maskedApiKey !== undefined).map(({ id }) => [id, "clave-ficticia"] as const),
      ),
    },
    chatEndpoints,
    selections: new ChatSelections(memoryState()),
    openProviders: vi.fn(),
  };
}

function postedTypes(postMessage: ReturnType<typeof fakeWebview>["postMessage"]): unknown[] {
  return postMessage.mock.calls.map(([message]) => (message as { type?: unknown }).type);
}

it("ofrece el catálogo de la suscripción y envía al plan sin guardar sus credenciales en el chat", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const token = "acceso-suscripcion-ficticio";
  const refresh = "renovacion-suscripcion-ficticia";
  const options = {
    ...conversationDeps([]), history, webview,
    subscription: {
      view: async () => ({ models: [{ id: "modelo-plan", label: "Modelo del plan" }] }),
      accessToken: async () => token,
      protectedValues: async () => [token, refresh],
    },
  };
  await view.openConversation(options);
  await receive({ type: "ready" });
  expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: "selection",
    pairs: [expect.objectContaining({ providerId: "chatgpt-subscription", model: "modelo-plan", modelLabel: "Modelo del plan" })],
  }));
  provider.get("https://api.openai.com").intercept({
    path: "/v1/responses", method: "POST", headers: { authorization: `Bearer ${token}` },
    body: (body) => {
      const request = JSON.parse(String(body));
      expect(request).toMatchObject({ model: "modelo-plan", stream: true, store: false });
      expect(request.input[0].content).toMatch(/\<SECRET/);
      expect(String(body)).not.toContain(refresh);
      return true;
    },
  }).reply(200, 'data: {"type":"response.output_text.delta","delta":"Hola desde el plan"}\n\ndata: {"type":"response.completed"}\n\n');
  await receive({ type: "send", text: "Revisa " + refresh, providerId: "chatgpt-subscription", model: "modelo-plan" });
  expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "reply", text: "Hola desde el plan" }));
  expect(inspect(postMessage.mock.calls)).not.toContain(refresh);
  expect(inspect(postMessage.mock.calls)).not.toContain(token);
  provider.assertNoPendingInterceptors();
});

it("lista los chats guardados en el lateral y restaura uno sin crear otro", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Conversación guardada");
  const prompt = await history.savePrompt(chat.id, "Hola");
  await history.saveReply(chat.id, prompt.requestId, "Respuesta");
  const { webview, postMessage, receive } = fakeWebview();
  const options = { ...conversationDeps([simulated]), history, webview, sidebarHistory: history };
  await view.openConversation(options);
  await receive({ type: "ready" });
  expect(postMessage).toHaveBeenCalledWith({
    type: "chatHistory",
    chats: [{ id: chat.id, title: chat.title, lastActivityAt: expect.any(String) }],
  });
  expect(history.listChats()).toHaveLength(1);

  await receive({ type: "openChat", chatId: "no-existe" });
  expect(postedTypes(postMessage)).not.toContain("chatRestored");
  await receive({ type: "openChat", chatId: chat.id });
  expect(postMessage).toHaveBeenCalledWith({
    type: "chatRestored",
    messages: [{ role: "user", text: "Hola" }, { role: "assistant", text: "Respuesta" }],
  });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(200, {
    choices: [{ message: { content: "Seguimos aquí" } }],
  });
  await receive({ type: "send", text: "Continuamos", providerId: "simulado", model: "modelo-simulado" });
  expect(history.listChats()).toHaveLength(1);
  expect(history.getMaskedMessages(chat.id).map(({ content }) => content)).toEqual([
    "Hola", "Respuesta", "Continuamos", "Seguimos aquí",
  ]);
  await receive({ type: "showChatHistory" });
  expect(postedTypes(postMessage).filter((type) => type === "chatHistory")).toHaveLength(2);
});

it("actualiza el historial al renombrar y vuelve a la lista si se elimina el chat abierto", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Antes");
  await history.savePrompt(chat.id, "Mensaje guardado");
  const { webview, postMessage, receive } = fakeWebview();
  const deps = conversationDeps([simulated]);
  let confirmed = false;
  const manageChat = async (action: { type: "renameChat" | "deleteChat"; chatId: string }) => {
    if (action.type === "renameChat") {
      await history.renameChat(action.chatId, "Después");
      return true;
    }
    if (!confirmed) return false;
    await history.deleteChat(action.chatId);
    return true;
  };
  const options = { ...deps, history, sidebarHistory: history, manageChat, webview };
  await view.openConversation(options);
  await receive({ type: "ready" });
  await receive({ type: "renameChat", chatId: chat.id });
  expect(postMessage).toHaveBeenCalledWith({ type: "chatHistory", chats: [
    { id: chat.id, title: "Después", lastActivityAt: expect.any(String) },
  ], canManage: true });
  await receive({ type: "openChat", chatId: chat.id });
  await receive({ type: "deleteChat", chatId: chat.id });
  expect(history.listChats()).toHaveLength(1);
  confirmed = true;
  await receive({ type: "deleteChat", chatId: chat.id });
  expect(history.getMaskedMessages(chat.id)).toEqual([]);
  expect(postMessage).toHaveBeenCalledWith({ type: "chatHistory", chats: [], canManage: true });
});

it.each(["manual", "auto"] as const)("la vista lateral avisa sobre el destino real en modo %s", async (mode) => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const configured: ProviderView[] = [
    { ...simulated, id: "openai", name: "OpenAI", models: ["modelo-manual"] },
    { ...simulated, id: "gemini", name: "Gemini", models: ["modelo-auto"] },
  ];
  const actual = mode === "auto" ? configured[1]! : configured[0]!;
  const sandbox = provider.get("https://proveedor.invalid");
  if (mode === "auto") {
    sandbox.intercept({ path: "/gemini", method: "POST" }).reply(429, { error: { status: "RESOURCE_EXHAUSTED", message: "clave-ficticia" } });
  } else {
    sandbox.intercept({ path: "/openai", method: "POST" }).reply(200, {
      choices: [{ message: { content: "Respuesta" } }],
    }, { headers: { "x-ratelimit-limit-requests": "100", "x-ratelimit-remaining-requests": "5" } });
  }
  const sidebar = vi.fn((_id: string, _provider: WebviewViewProvider) => ({ dispose() {} }));
  const deps = conversationDeps(configured, {
    openai: "https://proveedor.invalid/openai", gemini: "https://proveedor.invalid/gemini",
  });
  registerChatSidebar({ registerWebviewViewProvider: sidebar }, (lateralWebview) => view.openConversation({
    ...deps, webview: lateralWebview, history,
    choosePair: async () => ({ providerId: "gemini", model: "modelo-auto", level: 0 }),
  }), vi.fn(), undefined, "aura.chatRight");
  expect(sidebar.mock.calls[0]?.[0]).toBe("aura.chatRight");
  const sidebarProvider = sidebar.mock.calls[0]![1];
  await Reflect.apply(sidebarProvider.resolveWebviewView, sidebarProvider, [{
    webview, visible: true, onDidDispose: () => ({}), onDidChangeVisibility: () => ({}),
  }]);

  await receive({ type: "send", text: "Hola", providerId: "openai", model: "modelo-manual",
    ...(mode === "auto" ? { mode } : {}) });

  expect(postMessage).toHaveBeenCalledWith({
    type: "providerUsage", providerName: actual.name, model: actual.models[0],
    notice: mode === "auto" ? "gemini-limit" : "near-limit",
  });
  expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: mode === "auto" ? "error" : "reply" }));
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("clave-ficticia");
  provider.assertNoPendingInterceptors();
});

it("muestra el error del proveedor en la vista sin mostrar la respuesta del fallo", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Prueba");
  const postMessage = vi.fn(async (_message: unknown) => true);
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(503, { choices: [{ message: { content: "No debe mostrarse" } }] });

  const run: unknown = Reflect.get(view, "handleConversationMessage");
  expect(run).toBeTypeOf("function");
  if (typeof run !== "function") throw new Error("La vista de conversación no está disponible.");
  await run({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" }, {
    ...conversationDeps([simulated]), history, chatId: chat.id, postMessage,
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
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(503, { choices: [{ message: { content: "No debe mostrarse" } }] });
  const open: unknown = Reflect.get(view, "openConversation");
  expect(open).toBeTypeOf("function");
  if (typeof open !== "function") throw new Error("No se puede abrir la conversación.");
  await open({ ...conversationDeps([simulated]), history, webview });
  expect(webview.html).toContain("Reintentar");
  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  expect(postMessage).toHaveBeenCalledWith({ type: "error", message: "El proveedor no devolvió una respuesta válida." });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("No debe mostrarse");
  provider.assertNoPendingInterceptors();
});

it("abre la conversación con un proveedor y modelo configurados", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const open: unknown = Reflect.get(view, "openConversation");
  expect(open).toBeTypeOf("function");
  if (typeof open !== "function") throw new Error("No se puede abrir el chat configurado.");
  await open({
    ...conversationDeps(
      [{ id: "openai", name: "OpenAI", models: ["modelo-simulado"], status: "valid", maskedApiKey: "••••••••a1b2" }],
      { openai: "https://proveedor.invalid/chat" },
    ),
    history, webview,
  });
  provider.get("https://proveedor.invalid").intercept({
    path: "/chat", method: "POST",
    body: JSON.stringify({ model: "modelo-simulado", messages: [{ role: "user", content: "Hola" }] }),
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "ready" });
  await receive({ type: "send", text: "Hola", providerId: "openai", model: "modelo-simulado" });
  expect(postMessage).toHaveBeenCalledWith({ type: "reply", text: "Respuesta" });
  expect(webview.html).toContain("Chat de AURA");
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("clave-ficticia");
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("a1b2");
  expect(webview.html).not.toContain("clave-ficticia");
  provider.assertNoPendingInterceptors();
});

it("informa en la conversación de que falta un proveedor compatible", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const deps = conversationDeps([{ ...simulated, id: "sin-chat" }]);
  await view.openConversation({ ...deps, history, webview });

  await receive({ type: "ready" });
  await receive({ type: "send", text: "Hola", providerId: "sin-chat", model: "modelo-simulado" });

  expect(postMessage).toHaveBeenCalledWith({ type: "selection", pairs: [], auto });
  expect(postedTypes(postMessage)).not.toContain("accepted");
  expect(postedTypes(postMessage)).not.toContain("reply");
  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect(await history.getMessagesForDisplay(chat.id)).toEqual([]);
});

it("reintenta el envío fallido sin guardar de nuevo el prompt", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const open: unknown = Reflect.get(view, "openConversation");
  if (typeof open !== "function") throw new Error("No se puede abrir la conversación.");
  await open({ ...conversationDeps([simulated]), history, webview });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  await receive({ type: "retry", providerId: "simulado", model: "modelo-simulado" });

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
  const { webview, postMessage, receive } = fakeWebview();
  await view.openConversation({ ...conversationDeps([simulated]), history, webview });
  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  expect(postMessage).toHaveBeenCalledWith({ type: "error", message: "No se pudo completar la petición.", canRetry: false });
});

it("al cargar envía las parejas, la pareja inicial y el modo automático desactivado, sin claves", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const invalid: ProviderView = {
    id: "otro", name: "Otro", models: ["modelo-b"], status: "invalid", maskedApiKey: "••••••••c3d4",
  };
  await view.openConversation({
    ...conversationDeps([simulated, invalid], { ...endpoints, otro: "https://otro.invalid/chat" }), history, webview,
  });

  await receive({ type: "ready" });

  expect(postMessage).toHaveBeenCalledWith({
    type: "selection",
    pairs: [
      { providerId: "simulado", providerName: "Simulado", model: "modelo-simulado", available: true },
      { providerId: "otro", providerName: "Otro", model: "modelo-b", available: false, reason: "clave inválida, revísala en Proveedores" },
    ],
    selected: { providerId: "simulado", model: "modelo-simulado" },
    auto,
  });
  expect(JSON.stringify(postMessage.mock.calls)).not.toMatch(/a1b2|c3d4|clave-ficticia/);
});

it("recuerda la pareja elegida para el chat y la devuelve como seleccionada", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const second: ProviderView = { ...simulated, models: ["modelo-simulado", "modelo-b"] };
  const deps = conversationDeps([second]);
  await view.openConversation({ ...deps, history, webview });

  await receive({ type: "select", providerId: "simulado", model: "modelo-b" });

  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect(deps.selections.get(chat.id)).toEqual({ providerId: "simulado", model: "modelo-b" });
  expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "selection", selected: { providerId: "simulado", model: "modelo-b" },
  }));
});

it("no recuerda una pareja que no está disponible", async () => {
  const history = await activateWithSecrets();
  const { webview, receive } = fakeWebview();
  const deps = conversationDeps([simulated, { ...simulated, id: "otro", name: "Otro", status: "invalid" }],
    { ...endpoints, otro: "https://otro.invalid/chat" });
  await view.openConversation({ ...deps, history, webview });

  await receive({ type: "select", providerId: "otro", model: "modelo-simulado" });

  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect(deps.selections.get(chat.id)).toBeUndefined();
});

it("confirma el envío y manda el prompt enmascarado a la pareja elegida", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const other: ProviderView = { id: "otro", name: "Otro", models: ["modelo-b"], status: "unchecked", maskedApiKey: "••••••••c3d4" };
  await view.openConversation({
    ...conversationDeps([simulated, other], { ...endpoints, otro: "https://otro.invalid/chat" }), history, webview,
  });
  const fakeSecret = "AKIA" + "EXAMPLE000000000";
  provider.get("https://otro.invalid").intercept({
    path: "/chat", method: "POST",
    body: (body) => {
      expect(body).not.toContain(fakeSecret);
      expect(body).toContain("<SECRET_");
      expect(JSON.parse(body)).toMatchObject({ model: "modelo-b" });
      return true;
    },
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await receive({ type: "send", text: `Revisa ${fakeSecret}`, providerId: "otro", model: "modelo-b" });

  expect(postedTypes(postMessage)).toEqual(["accepted", "comparison", "reply"]);
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain(fakeSecret);
  provider.assertNoPendingInterceptors();
});

it("avisa si la pareja no está disponible al enviar y no guarda ni envía el prompt", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  await view.openConversation({
    ...conversationDeps([{ ...simulated, status: "invalid" }]), history, webview,
  });

  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });

  expect(postMessage).toHaveBeenCalledWith({
    type: "unavailable",
    message: "Simulado · modelo-simulado ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.",
  });
  expect(postedTypes(postMessage)).not.toContain("accepted");
  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect(await history.getMessagesForDisplay(chat.id)).toEqual([]);
});

it("al reintentar envía el mismo prompt a la pareja elegida en ese momento", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const other: ProviderView = { id: "otro", name: "Otro", models: ["modelo-b"], status: "valid", maskedApiKey: "••••••••c3d4" };
  await view.openConversation({
    ...conversationDeps([simulated, other], { ...endpoints, otro: "https://otro.invalid/chat" }), history, webview,
  });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://otro.invalid").intercept({
    path: "/chat", method: "POST",
    body: JSON.stringify({ model: "modelo-b", messages: [{ role: "user", content: "Hola" }] }),
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  await receive({ type: "select", providerId: "otro", model: "modelo-b" });
  await receive({ type: "retry", providerId: "otro", model: "modelo-b" });

  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect((await history.getMessagesForDisplay(chat.id)).map(({ role, content }) => ({ role, content })))
    .toEqual([{ role: "user", content: "Hola" }, { role: "assistant", content: "Respuesta" }]);
  expect(postMessage).toHaveBeenCalledWith({ type: "reply", text: "Respuesta" });
  provider.assertNoPendingInterceptors();
});

it("conserva el prompt pendiente si la pareja no está disponible al reintentar", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const other: ProviderView = { id: "otro", name: "Otro", models: ["modelo-b"], status: "invalid", maskedApiKey: "••••••••c3d4" };
  await view.openConversation({
    ...conversationDeps([simulated, other], { ...endpoints, otro: "https://otro.invalid/chat" }), history, webview,
  });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  await receive({ type: "retry", providerId: "otro", model: "modelo-b" });
  expect(postMessage).toHaveBeenCalledWith({
    type: "unavailable",
    message: "Otro · modelo-b ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.",
  });
  await receive({ type: "retry", providerId: "simulado", model: "modelo-simulado" });

  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect((await history.getMessagesForDisplay(chat.id)).map(({ role, content }) => ({ role, content })))
    .toEqual([{ role: "user", content: "Hola" }, { role: "assistant", content: "Respuesta" }]);
  provider.assertNoPendingInterceptors();
});

it("deja la selección vacía si la pareja del chat ya no está disponible", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Prueba");
  const postMessage = vi.fn(async (_message: unknown) => true);
  const deps = conversationDeps([simulated, { ...simulated, id: "otro", name: "Otro", status: "invalid" }],
    { ...endpoints, otro: "https://otro.invalid/chat" });
  await deps.selections.remember(chat.id, { providerId: "otro", model: "modelo-simulado" });

  await view.handleConversationMessage({ type: "ready" }, { ...deps, history, chatId: chat.id, postMessage });

  expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "selection" }));
  expect(postMessage.mock.calls[0]?.[0]).not.toHaveProperty("selected");
});

it("al no estar disponible la pareja, vuelve a enviar la lista sin pareja elegida antes del aviso", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const providers = [simulated, { ...simulated, id: "otro", name: "Otro" }];
  const deps = conversationDeps(providers, { ...endpoints, otro: "https://otro.invalid/chat" });
  await view.openConversation({ ...deps, history, webview });
  await receive({ type: "select", providerId: "otro", model: "modelo-simulado" });
  providers[1] = { ...simulated, id: "otro", name: "Otro", status: "invalid" };
  postMessage.mockClear();

  await receive({ type: "send", text: "Hola", providerId: "otro", model: "modelo-simulado" });

  expect(postedTypes(postMessage)).toEqual(["selection", "unavailable"]);
  const [selection] = postMessage.mock.calls[0] ?? [];
  expect(selection).not.toHaveProperty("selected");
  expect(selection).toMatchObject({ pairs: [
    { providerId: "simulado", available: true },
    { providerId: "otro", available: false },
  ] });
});

it("vuelve a enviar la lista al actualizarla y permite enviar en el mismo chat al añadir un proveedor", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const providers: ProviderView[] = [];
  const conversation = await view.openConversation({ ...conversationDeps(providers), history, webview });
  await receive({ type: "ready" });
  expect(postMessage).toHaveBeenLastCalledWith({ type: "selection", pairs: [], auto });

  providers.push(simulated);
  const refresh: unknown = Reflect.get(conversation, "refresh");
  expect(refresh).toBeTypeOf("function");
  if (typeof refresh !== "function") throw new Error("La conversación no se puede actualizar.");
  await refresh.call(conversation);

  expect(postMessage).toHaveBeenLastCalledWith({
    type: "selection",
    pairs: [{ providerId: "simulado", providerName: "Simulado", model: "modelo-simulado", available: true }],
    selected: { providerId: "simulado", model: "modelo-simulado" },
    auto,
  });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  expect(postMessage).toHaveBeenLastCalledWith({ type: "reply", text: "Respuesta" });
  expect(history.listChats()).toHaveLength(1);
  provider.assertNoPendingInterceptors();
});

it("deja la selección vacía si deja de estar disponible la pareja mostrada al abrir, sin cambiar a otra", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const providers: ProviderView[] = [simulated, { ...simulated, id: "otro", name: "Otro" }];
  const conversation = await view.openConversation({
    ...conversationDeps(providers, { ...endpoints, otro: "https://otro.invalid/chat" }), history, webview,
  });
  await receive({ type: "ready" });
  expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
    selected: { providerId: "simulado", model: "modelo-simulado" },
  }));

  providers[0] = { ...simulated, status: "invalid" };
  await conversation.refresh();

  expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: "selection" }));
  expect(postMessage.mock.lastCall?.[0]).not.toHaveProperty("selected");
});

it("nombra con el catálogo al proveedor que ya no está configurado al avisar de que no está disponible", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  await view.openConversation({
    ...conversationDeps([simulated], endpoints, [
      { id: "simulado", name: "Simulado", models: ["modelo-simulado"] },
      { id: "otro", name: "Otro proveedor", models: ["modelo-b"] },
    ]),
    history, webview,
  });

  await receive({ type: "send", text: "Hola", providerId: "otro", model: "modelo-b" });

  expect(postMessage).toHaveBeenLastCalledWith({
    type: "unavailable",
    message: "Otro proveedor · modelo-b ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.",
  });
});

it("no muestra el identificador de un proveedor que no está en el catálogo al avisar de que no está disponible", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  await view.openConversation({ ...conversationDeps([simulated]), history, webview });

  await receive({ type: "send", text: "Hola", providerId: "desconocido", model: "modelo-b" });

  expect(postMessage).toHaveBeenLastCalledWith({
    type: "unavailable",
    message: "El modelo que tenías elegido ya no está disponible. Elige otro.",
  });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("desconocido");
});

it("si no se pueden leer los proveedores al actualizar la lista, envía la última lista sin tocar el reintento pendiente", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const deps = conversationDeps([simulated]);
  let failing = false;
  const listProviders = deps.providers.listProviders;
  deps.providers.listProviders = async () => {
    if (failing) throw new Error("fallo ficticio");
    return listProviders();
  };
  const conversation = await view.openConversation({ ...deps, history, webview });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" });
  postMessage.mockClear();

  failing = true;
  await receive({ type: "ready" });
  await receive({ type: "select", providerId: "simulado", model: "modelo-simulado" });
  await conversation.refresh();

  const lastList = {
    type: "selection",
    pairs: [{ providerId: "simulado", providerName: "Simulado", model: "modelo-simulado", available: true }],
    selected: { providerId: "simulado", model: "modelo-simulado" },
    auto,
  };
  expect(postMessage.mock.calls.map(([message]) => message)).toEqual([lastList, lastList, lastList]);

  failing = false;
  await receive({ type: "retry", providerId: "simulado", model: "modelo-simulado" });
  const chat = history.listChats()[0];
  if (!chat) throw new Error("No se creó el chat.");
  expect((await history.getMessagesForDisplay(chat.id)).map(({ role, content }) => ({ role, content })))
    .toEqual([{ role: "user", content: "Hola" }, { role: "assistant", content: "Respuesta" }]);
  provider.assertNoPendingInterceptors();
});

it("si no se pueden leer los proveedores al cargar por primera vez, envía una lista vacía en vez de un error", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const deps = conversationDeps([simulated]);
  deps.providers.listProviders = async () => { throw new Error("fallo ficticio"); };
  await view.openConversation({ ...deps, history, webview });

  await receive({ type: "ready" });

  expect(postMessage.mock.calls.map(([message]) => message)).toEqual([{ type: "selection", pairs: [], auto }]);
});

it("actualiza la lista en orden, de modo que una lectura antigua no pisa a una más nueva", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  const deps = conversationDeps([simulated]);
  let finishOldRead: (providers: ProviderView[]) => void = () => {};
  const reads: Array<() => Promise<ProviderView[]>> = [
    () => new Promise((resolve) => { finishOldRead = resolve; }),
    async () => [simulated],
  ];
  deps.providers.listProviders = async () => (reads.shift() ?? (async () => [simulated]))();
  const conversation = await view.openConversation({ ...deps, history, webview });

  const oldUpdate = conversation.refresh();
  const newUpdate = receive({ type: "ready" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  finishOldRead([]);
  await Promise.all([oldUpdate, newUpdate]);

  expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "selection",
    pairs: [{ providerId: "simulado", providerName: "Simulado", model: "modelo-simulado", available: true }],
  }));
});

it("abre la vista de proveedores cuando la webview lo pide", async () => {
  const history = await activateWithSecrets();
  const { webview, receive } = fakeWebview();
  const deps = conversationDeps([]);
  await view.openConversation({ ...deps, history, webview });

  await receive({ type: "openProviders" });

  expect(deps.openProviders).toHaveBeenCalledOnce();
});

it("gestiona el fallo al abrir la vista de proveedores sin dejar promesas rechazadas ni enviar un error", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  let opened = 0;
  // Función normal y no vi.fn: vi.fn gestiona por su cuenta las promesas que devuelve.
  const deps = { ...conversationDeps([]), openProviders: () => { opened += 1; return Promise.reject(new Error("fallo ficticio")); } };
  await view.openConversation({ ...deps, history, webview });
  const unhandled = vi.fn();
  process.on("unhandledRejection", unhandled);

  try {
    await receive({ type: "openProviders" });
    await new Promise((resolve) => setTimeout(resolve, 10));
  } finally {
    process.off("unhandledRejection", unhandled);
  }

  expect(opened).toBe(1);
  expect(unhandled).not.toHaveBeenCalled();
  expect(postMessage).not.toHaveBeenCalled();
});

it("HU10-T04: acompaña la respuesta con el informe de detecciones sin el valor original", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T15:30:00.000Z"));
  try {
    const history = await activateWithSecrets();
    const fakeSecret = "AKIA" + "EXAMPLE000000000";
    let marker = "";
    provider.get("https://proveedor.invalid").intercept({
      path: "/chat", method: "POST",
      body: (body) => { marker = /<SECRET_[^>]+>/.exec(body)?.[0] ?? ""; return true; },
    }).reply(200, { choices: [{ message: { content: "Usa variables de entorno." } }] });
    const { webview, postMessage, receive } = fakeWebview();
    await view.openConversation({ ...conversationDeps([simulated]), history, webview });

    await receive({ type: "send", text: `Revisa:\nAWS=${fakeSecret}`, providerId: "simulado", model: "modelo-simulado" });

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
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  await view.openConversation({ ...conversationDeps([simulated]), history, webview });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  const fakeSecret = "AKIA" + "EXAMPLE000000000";

  await receive({ type: "send", text: `AWS=${fakeSecret}`, providerId: "simulado", model: "modelo-simulado" });
  await receive({ type: "retry", providerId: "simulado", model: "modelo-simulado" });

  expect(postMessage).toHaveBeenLastCalledWith({
    type: "reply", text: "Respuesta",
    report: expect.objectContaining({
      detections: [expect.objectContaining({ type: "aws-access-key-id", location: { line: 1, column: 5 } })],
    }),
  });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain(fakeSecret);
  provider.assertNoPendingInterceptors();
});

const catalogRoutes = [
  { id: "openai", origin: "https://api.openai.com", path: "/v1/chat/completions", model: "gpt-4.1-mini" },
  { id: "anthropic", origin: "https://api.anthropic.com", path: "/v1/messages", model: "claude-haiku-4-5-20251001" },
  { id: "gemini", origin: "https://generativelanguage.googleapis.com", path: "/v1beta/openai/chat/completions", model: "gemini-3.5-flash-lite" },
  { id: "groq", origin: "https://api.groq.com", path: "/openai/v1/chat/completions", model: "openai/gpt-oss-120b" },
  { id: "deepseek", origin: "https://api.deepseek.com", path: "/chat/completions", model: "deepseek-v4-pro" },
] as const;
type CatalogRoute = typeof catalogRoutes[number];
const fakeCatalogKey = (id: string) => `credencial-ficticia-de-${id}`;

async function openCatalogConversation(options: {
  beforeCredentialRead?: (id: string) => void;
  optimize?: view.ConversationDeps["optimize"];
} = {}) {
  const values = new Map<string, string>();
  const credentials = new SecretStorageCredentialStore({
    get: async (id) => {
      options.beforeCredentialRead?.(id);
      return values.get(id);
    },
    store: async (id, value) => { values.set(id, value); },
    delete: async (id) => { values.delete(id); },
  });
  const providers = new ProvidersService(memoryState(), credentials, async () => ({ ok: true }));
  for (const { id, models } of await providers.listCatalog()) {
    await providers.addProvider(id, models, fakeCatalogKey(id));
  }
  const historySecrets = new Map<string, string>();
  const history = await activateWithSecrets(historySecrets);
  const fake = fakeWebview();
  await view.openConversation({
    history, providers, webview: fake.webview,
    ...(options.optimize ? { optimize: options.optimize } : {}),
    selections: new ChatSelections(memoryState()), openProviders: vi.fn(),
  });
  return { ...fake, history, historySecrets, providers, credentials };
}

function matchCatalogRequest({ id, origin, path, model }: CatalogRoute, content: RegExp) {
  const key = fakeCatalogKey(id);
  return provider.get(origin).intercept({
    path, method: "POST",
    headers: (headers) => {
      if (headers["content-type"] !== "application/json") return false;
      return id === "anthropic"
        ? headers["x-api-key"] === key && headers["anthropic-version"] === "2023-06-01" && !Object.hasOwn(headers, "authorization")
        : headers.authorization === `Bearer ${key}` && !Object.hasOwn(headers, "x-api-key");
    },
    body: (body) => {
      const request = JSON.parse(body);
      expect(body.includes(key)).toBe(false);
      expect(request).toEqual({
        model, messages: [{ role: "user", content: expect.stringMatching(content) }],
        ...(id === "anthropic" ? { max_tokens: 1024 } : {}),
      });
      return true;
    },
  });
}

it.each(catalogRoutes)("envía al catálogo real mediante el selector: $id", async (route) => {
  const { id, model } = route;
  const key = fakeCatalogKey(id);
  const detectedKey = "AKIA" + "EXAMPLE000000000";
  const { webview, postMessage, receive, history } = await openCatalogConversation();
  matchCatalogRequest(route, /^Analiza <SECRET_API_KEY> y <SECRET_[0-9a-f-]{36}_1>$/)
    .reply(200, id === "anthropic"
      ? { content: [{ type: "text", text: "Respuesta " }, { type: "text", text: id }] }
      : { choices: [{ message: { content: `Respuesta ${id}` } }] });
  await receive({ type: "ready" });
  expect(postMessage).toHaveBeenLastCalledWith({
    type: "selection",
    pairs: expect.arrayContaining(catalogRoutes.map((item) => expect.objectContaining({
      providerId: item.id, model: item.model, available: true,
    }))),
    selected: { providerId: "openai", model: "gpt-4.1" },
    auto,
  });
  await receive({ type: "select", providerId: id, model });
  expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "selection", selected: { providerId: id, model },
  }));
  await receive({
    type: "send", providerId: id, model, text: `Analiza ${key} y ${detectedKey}`,
    url: "https://destino-no-autorizado.invalid/robar", protocol: "anthropic-messages",
  });
  expect(postMessage).toHaveBeenCalledWith({ type: "accepted", text: `Analiza <SECRET_API_KEY> y ${detectedKey}` });
  expect(postMessage).toHaveBeenLastCalledWith({
    type: "reply", text: `Respuesta ${id}`,
    report: expect.objectContaining({ detections: [expect.objectContaining({ type: "aws-access-key-id" })] }),
  });
  expect(JSON.stringify(postMessage.mock.calls).includes(key)).toBe(false);
  expect(webview.html.includes(key)).toBe(false);
  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  const stored = JSON.stringify(history.getMaskedMessages(chat.id));
  expect(stored.includes(key)).toBe(false);
  expect(stored.includes(detectedKey)).toBe(false);
  provider.assertNoPendingInterceptors();
});

const catalogFailures = [
  { failure: "red", status: undefined, message: "No se pudo conectar con el proveedor." },
  { failure: "autenticación", status: 401, message: "No se pudo autenticar la petición al proveedor." },
  { failure: "proveedor", status: 503, message: "El proveedor no devolvió una respuesta válida." },
  { failure: "eco de la clave", status: 200, message: "El proveedor no devolvió una respuesta válida." },
  { failure: "redirección", status: 307, message: "No se pudo conectar con el proveedor." },
] as const;

it.each(catalogFailures)("muestra un error fijo de $failure desde el catálogo real", async ({ status, message }) => {
  const route = catalogRoutes[1];
  const key = fakeCatalogKey(route.id);
  const { postMessage, receive } = await openCatalogConversation();
  provider.enableCallHistory();
  const request = matchCatalogRequest(route, /^Hola$/);
  if (status === undefined) request.replyWithError(new Error(key));
  else request.reply(status, { content: [{ type: "text", text: key }] }, {
    headers: status === 307 ? { location: "https://destino-no-autorizado.invalid/robar" } : {},
  });

  const logs = (["error", "warn", "log"] as const).map((level) => vi.spyOn(console, level));
  try {
    await receive({ type: "ready" });
    await receive({ type: "select", providerId: route.id, model: route.model });
    await receive({ type: "send", providerId: route.id, model: route.model, text: "Hola" });

    expect(postMessage).toHaveBeenLastCalledWith({ type: "error", message });
    expect(JSON.stringify(postMessage.mock.calls).includes(key)).toBe(false);
    expect(JSON.stringify(logs.flatMap((log) => log.mock.calls.map((args) => args.map(String)))).includes(key)).toBe(false);
    expect(provider.getCallHistory()?.calls().map(({ fullUrl }) => fullUrl)).toEqual([route.origin + route.path]);
    provider.assertNoPendingInterceptors();
  } finally {
    logs.forEach((log) => log.mockRestore());
  }
});

it("resuelve el protocolo y modelo del catálogo de nuevo al reintentar", async () => {
  const anthropic = catalogRoutes[1];
  const groq = catalogRoutes[3];
  const { history, receive, postMessage } = await openCatalogConversation();
  matchCatalogRequest(anthropic, /^Hola$/).reply(503, {});
  matchCatalogRequest(groq, /^Hola$/).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "ready" });
  await receive({ type: "send", providerId: anthropic.id, model: anthropic.model, text: "Hola" });
  await receive({ type: "select", providerId: groq.id, model: groq.model });
  await receive({ type: "retry", providerId: groq.id, model: groq.model });

  expect(postMessage).toHaveBeenLastCalledWith({ type: "reply", text: "Respuesta" });
  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  expect(history.getMaskedMessages(chat.id).map(({ content }) => content)).toEqual(["Hola", "Respuesta"]);
  provider.assertNoPendingInterceptors();
});

it.each([false, true])("oculta desde el primer guardado la clave de otro proveedor (reintento=%s)", async (retry) => {
  const a = catalogRoutes[1];
  const b = catalogRoutes[3];
  const keyB = fakeCatalogKey(b.id);
  const text = `Usa ${keyB}`;
  const masked = "Usa <SECRET_API_KEY>";
  expect(maskSecrets(text)).toBe(text);
  const { history, receive, postMessage } = await openCatalogConversation();

  provider.enableCallHistory();
  provider.get(a.origin).intercept({
    path: a.path, method: "POST",
    headers: { "x-api-key": fakeCatalogKey(a.id), "anthropic-version": "2023-06-01" },
  }).reply(503, {});
  if (retry) {
    matchCatalogRequest(b, /^Usa <SECRET_API_KEY>$/)
      .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  }

  await receive({ type: "ready" });
  await receive({ type: "select", providerId: a.id, model: a.model });
  await receive({ type: "send", providerId: a.id, model: a.model, text });
  expect(postMessage).toHaveBeenLastCalledWith({ type: "error", message: "El proveedor no devolvió una respuesta válida." });

  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  const before = history.getMaskedMessages(chat.id);
  const bodyA = provider.getCallHistory()?.firstCall()?.body;
  expect.soft(bodyA?.includes(keyB)).toBe(false);
  expect.soft(bodyA).toContain(masked);
  expect.soft(before.map(({ role, content }) => [role, content])).toEqual([["user", masked]]);
  expect.soft((await readFile(join(directory, "aura.sqlite"))).includes(Buffer.from(keyB))).toBe(false);
  expect.soft(postMessage).toHaveBeenCalledWith({ type: "accepted", text: masked });

  if (retry) {
    await receive({ type: "select", providerId: b.id, model: b.model });
    await receive({ type: "retry", providerId: b.id, model: b.model });
    expect(postMessage).toHaveBeenLastCalledWith({ type: "reply", text: "Respuesta" });
    const after = history.getMaskedMessages(chat.id);
    expect(after.filter(({ role }) => role === "user")).toEqual(before);
    expect(after[1]?.requestId).toBe(before[0]?.requestId);
    expect.soft(after.some(({ content }) => content.includes(keyB))).toBe(false);
    expect.soft((await readFile(join(directory, "aura.sqlite"))).includes(Buffer.from(keyB))).toBe(false);
  }

  expect(provider.getCallHistory()?.calls()).toHaveLength(retry ? 2 : 1);
  provider.assertNoPendingInterceptors();
});

it("mantiene irreversibles varias claves, incluso ante el eco de otro proveedor", async () => {
  const a = catalogRoutes[1];
  const keyA = fakeCatalogKey(a.id);
  const keyB = fakeCatalogKey(catalogRoutes[3].id);
  const patternedKey = "AKIA" + "EXAMPLE000000000";
  const otherSecret = "AKIA" + "EXAMPLE000000001";
  const text = `A=${keyA} B=${keyB} C=${patternedKey} AWS=${otherSecret}`;
  const maskedKeys = "A=<SECRET_API_KEY> B=<SECRET_API_KEY> C=<SECRET_API_KEY>";
  const { history, historySecrets, providers, receive, postMessage } = await openCatalogConversation();
  await providers.updateApiKey(catalogRoutes[2].id, patternedKey);

  matchCatalogRequest(a, /^A=<SECRET_API_KEY> B=<SECRET_API_KEY> C=<SECRET_API_KEY> AWS=<SECRET_[0-9a-f-]{36}_1>$/)
    .reply(200, { content: [{ type: "text", text: `Eco de B: ${keyB}` }] });

  const logs = (["log", "warn", "error"] as const).map((level) => vi.spyOn(console, level));
  try {
    await receive({ type: "ready" });
    await receive({ type: "send", text, providerId: a.id, model: a.model });

    const [chat] = history.listChats();
    if (!chat) throw new Error("No se creó el chat.");
    const displayed = await history.getMessagesForDisplay(chat.id);
    expect(displayed[0]?.content).toBe(`${maskedKeys} AWS=${otherSecret}`);
    expect.soft(displayed[1]?.content).toBe("Eco de B: <SECRET_API_KEY>");
    expect.soft(history.getMaskedMessages(chat.id)[1]?.content).toBe("Eco de B: <SECRET_API_KEY>");
    expect(postMessage).toHaveBeenCalledWith({ type: "accepted", text: `${maskedKeys} AWS=${otherSecret}` });
    expect.soft(postMessage).toHaveBeenLastCalledWith({
      type: "reply", text: "Eco de B: <SECRET_API_KEY>",
      report: expect.objectContaining({ detections: [expect.objectContaining({
        type: "aws-access-key-id", location: { line: 1, column: text.indexOf(otherSecret) + 1 },
      })] }),
    });
    const mappings = JSON.stringify([...historySecrets.values()]);
    expect(mappings).toContain(otherSecret);
    const outputs = [mappings, JSON.stringify(postMessage.mock.calls), inspect(logs.flatMap((log) => log.mock.calls))];
    for (const key of [keyA, keyB, patternedKey]) {
      expect.soft(outputs.some((output) => output.includes(key))).toBe(false);
    }
    provider.assertNoPendingInterceptors();
  } finally {
    logs.forEach((log) => log.mockRestore());
  }
});

it.each([undefined, "", " \t"])("envía con otro proveedor si falta una clave ajena: %j", async (missingKey) => {
  const [a, , b, c] = catalogRoutes;
  const text = `Hola ${fakeCatalogKey(c.id)}`;
  const { credentials, history, receive, postMessage } = await openCatalogConversation();
  const read = credentials.getApiKey.bind(credentials);
  vi.spyOn(credentials, "getApiKey").mockImplementation(async (id) => id === b.id ? missingKey : read(id));
  matchCatalogRequest(a, /^Hola <SECRET_API_KEY>$/)
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await receive({ type: "send", text, providerId: a.id, model: a.model });

  expect(postMessage).toHaveBeenLastCalledWith({ type: "reply", text: "Respuesta" });
  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  expect(history.getMaskedMessages(chat.id).map(({ content }) => content))
    .toEqual(["Hola <SECRET_API_KEY>", "Respuesta"]);
  provider.assertNoPendingInterceptors();
});

it.each([
  [new CredentialStoreUnavailableError(), "No se puede acceder al almacén seguro del sistema."],
  [new Error("Fallo interno"), "No se pudo completar la petición."],
])("distingue el fallo al reunir las claves: %s", async (error, message) => {
  const [a] = catalogRoutes;
  const { providers, history, receive, postMessage } = await openCatalogConversation();
  provider.enableCallHistory();
  vi.spyOn(providers, "readChatApiKeys").mockRejectedValueOnce(error);

  await receive({ type: "send", text: "Hola", providerId: a.id, model: a.model });

  expect(postMessage).toHaveBeenLastCalledWith({ type: "error", message, canRetry: false });
  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  expect(history.getMaskedMessages(chat.id)).toEqual([]);
  expect(provider.getCallHistory()?.calls() ?? []).toHaveLength(0);
});

it.each([
  { phase: "primer envío", route: "selector", failAtRead: 1 },
  { phase: "primer envío", route: "enmascarado", failAtRead: 2 },
  { phase: "reintento", route: "selector", failAtRead: 1 },
  { phase: "reintento", route: "enmascarado", failAtRead: 2 },
])("mantiene el prompt protegido si falla el almacén en $phase desde $route", async ({ phase, failAtRead }) => {
  const a = catalogRoutes[1];
  const b = catalogRoutes[3];
  const retry = phase === "reintento";
  const unreadableProvider = retry ? a.id : b.id;
  let failRead = false;
  let readCount = 0;
  const { history, receive, postMessage } = await openCatalogConversation({
    beforeCredentialRead: (id) => {
      if (failRead && id === `aura.apiKey.${unreadableProvider}` && ++readCount === failAtRead) {
        throw new Error(fakeCatalogKey(unreadableProvider));
      }
    },
  });
  provider.enableCallHistory();
  await receive({ type: "ready" });
  if (retry) {
    matchCatalogRequest(a, /^Hola$/).reply(503, {});
    await receive({ type: "send", text: "Hola", providerId: a.id, model: a.model });
    await receive({ type: "select", providerId: b.id, model: b.model });
  }

  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  const before = history.getMaskedMessages(chat.id);
  failRead = true;
  await receive(retry
    ? { type: "retry", providerId: b.id, model: b.model }
    : { type: "send", text: `Hola ${fakeCatalogKey(b.id)}`, providerId: a.id, model: a.model });
  failRead = false;
  expect(readCount).toBe(failAtRead);

  expect(history.getMaskedMessages(chat.id)).toEqual(before);
  expect(provider.getCallHistory()?.calls() ?? []).toHaveLength(retry ? 1 : 0);
  expect(postedTypes(postMessage).filter((type) => type === "accepted")).toHaveLength(retry ? 1 : 0);
  expect.soft(postMessage).toHaveBeenLastCalledWith({
    type: "error",
    message: "No se puede acceder al almacén seguro del sistema.",
    ...(retry ? {} : { canRetry: false }),
  });

  if (retry) {
    matchCatalogRequest(b, /^Hola$/).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
    await receive({ type: "retry", providerId: b.id, model: b.model });
    expect(postMessage).toHaveBeenLastCalledWith({ type: "reply", text: "Respuesta" });
    const after = history.getMaskedMessages(chat.id);
    expect(after.filter(({ role }) => role === "user")).toEqual(before);
    expect(after[1]?.requestId).toBe(before[0]?.requestId);
  }
  provider.assertNoPendingInterceptors();
});

it("protege en el reintento una clave que se configuró después del primer envío", async () => {
  const a = catalogRoutes[1];
  const b = catalogRoutes[3];
  const c = catalogRoutes[2];
  const laterKey = "credencial-ficticia-para-rotacion";
  const optimize = vi.fn<typeof optimizePrompt>(async ({ prompt }) => ({
    status: "unchanged", original: prompt, optimized: prompt, reason: "no_opportunity",
  }));
  const { history, providers, receive, postMessage } = await openCatalogConversation({ optimize });

  provider.enableCallHistory();
  provider.get(a.origin).intercept({ path: a.path, method: "POST" }).reply(503, {});
  await receive({ type: "ready" });
  await receive({ type: "send", text: `Revisa ${laterKey}`, providerId: a.id, model: a.model });
  const [chat] = history.listChats();
  if (!chat) throw new Error("No se creó el chat.");
  const before = history.getMaskedMessages(chat.id);

  await providers.updateApiKey(c.id, laterKey);
  optimize.mockImplementationOnce(async ({ prompt }) => ({
    status: "optimized", original: prompt, optimized: `${prompt} (resumen)` as MaskedText,
    tokens: { before: 10, after: 8, counterId: "simulado", estimate: true },
  }));
  provider.get(b.origin).intercept({
    path: b.path, method: "POST", headers: { authorization: `Bearer ${fakeCatalogKey(b.id)}` },
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "select", providerId: b.id, model: b.model });
  await receive({ type: "retry", providerId: b.id, model: b.model });

  expect(postMessage).toHaveBeenLastCalledWith({ type: "reply", text: "Respuesta" });
  const body = provider.getCallHistory()?.lastCall()?.body;
  expect.soft(body?.includes(laterKey)).toBe(false);
  const expected = "Revisa <SECRET_API_KEY> (resumen)";
  expect.soft(body).toContain(expected);
  expect(optimize).toHaveBeenLastCalledWith({
    prompt: "Revisa <SECRET_API_KEY>", pair: { providerId: b.id, model: b.model },
  }, expect.any(Function));
  const after = history.getMaskedMessages(chat.id);
  expect(after.filter(({ role }) => role === "user")).toEqual([{ ...before[0], optimizedContent: expected }]);
  expect(after[1]?.requestId).toBe(before[0]?.requestId);
  provider.assertNoPendingInterceptors();
});

it("HU05-T05: comunica a la webview el aviso O-01 si el optimizador falla", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Prueba");
  const postMessage = vi.fn(async (_message: unknown) => true);
  provider.get("https://proveedor.invalid").intercept({
    path: "/chat", method: "POST",
    body: JSON.stringify({ model: "modelo-simulado", messages: [{ role: "user", content: "Hola" }] }),
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await view.handleConversationMessage({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" }, {
    ...conversationDeps([simulated]), history, chatId: chat.id, postMessage,
    optimize: async () => { throw new Error("Fallo interno"); },
  });

  expect(postMessage).toHaveBeenLastCalledWith({
    type: "reply", text: "Respuesta", notice: "No se pudo optimizar el prompt; se ha enviado sin optimizar.",
  });
  expect(JSON.stringify(postMessage.mock.calls)).not.toContain("Fallo interno");
  provider.assertNoPendingInterceptors();
});

it("HU05-T05: si la pareja manual no está disponible, no llama al optimizador", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Prueba");
  const postMessage = vi.fn(async (_message: unknown) => true);
  const optimize = vi.fn();

  await view.handleConversationMessage({ type: "send", text: "Hola", providerId: "simulado", model: "modelo-simulado" }, {
    ...conversationDeps([{ ...simulated, status: "invalid" }]), history, chatId: chat.id, postMessage, optimize,
  });

  expect(postedTypes(postMessage)).toContain("unavailable");
  expect(optimize).not.toHaveBeenCalled();
  expect(history.getMaskedMessages(chat.id)).toEqual([]);
});

/** Optimizador simulado que quita espacios repetidos, conservando los marcadores. */
async function optimizeSpaces({ prompt }: { prompt: string }): Promise<OptimizationResult> {
  const optimized = prompt.replace(/ {2,}/g, " ");
  return {
    status: "optimized", original: prompt, optimized, tokens: { before: 10, after: 8, counterId: "simulado", estimate: true },
  } as OptimizationResult;
}

it("HU05-T04: manda antes de la respuesta la comparación con el original y el optimizado, enmascarados", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Prueba");
  const postMessage = vi.fn(async (_message: unknown) => true);
  const fakeSecret = "AKIA" + "EXAMPLE000000000";
  let sent = "";
  provider.get("https://proveedor.invalid").intercept({
    path: "/chat", method: "POST",
    body: (body) => { sent = (JSON.parse(body) as { messages: Array<{ content: string }> }).messages[0]?.content ?? ""; return true; },
  }).reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await view.handleConversationMessage(
    { type: "send", text: `Revisa   esta clave: ${fakeSecret}`, providerId: "simulado", model: "modelo-simulado" },
    { ...conversationDeps([simulated]), history, chatId: chat.id, postMessage, optimize: optimizeSpaces },
  );

  expect(postedTypes(postMessage)).toEqual(["accepted", "comparison", "reply"]);
  const [stored] = history.getMaskedMessages(chat.id);
  expect(postMessage).toHaveBeenCalledWith({ type: "comparison", original: stored?.content, optimized: sent });
  expect(stored?.content).toMatch(/^Revisa {3}esta clave: <SECRET_[0-9a-f-]{36}_1>$/);
  expect(sent).toMatch(/^Revisa esta clave: <SECRET_[0-9a-f-]{36}_1>$/);
  expect(JSON.stringify(postMessage.mock.calls.filter(([message]) => (message as { type: string }).type !== "accepted")))
    .not.toContain(fakeSecret);
  provider.assertNoPendingInterceptors();
});

it("HU05-T04: indica en la comparación que el prompt no se optimizó, si no hubo cambios o el optimizador falló", async () => {
  const history = await activateWithSecrets();
  const chat = await history.createChat("Prueba");
  const postMessage = vi.fn(async (_message: unknown) => true);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
      .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  }
  const unchanged = async ({ prompt }: { prompt: string }) =>
    ({ status: "unchanged", original: prompt, optimized: prompt, reason: "no_opportunity" }) as OptimizationResult;
  const failing = async (): Promise<OptimizationResult> => { throw new Error("Fallo interno"); };

  for (const [text, optimize] of [["Hola", unchanged], ["Adiós", failing]] as const) {
    await view.handleConversationMessage({ type: "send", text, providerId: "simulado", model: "modelo-simulado" }, {
      ...conversationDeps([simulated]), history, chatId: chat.id, postMessage, optimize,
    });
  }

  const comparisons = postMessage.mock.calls.map(([message]) => message)
    .filter((message) => (message as { type: string }).type === "comparison");
  expect(comparisons).toEqual([{ type: "comparison", original: "Hola" }, { type: "comparison", original: "Adiós" }]);
  provider.assertNoPendingInterceptors();
});

it("HU05-T04: al reintentar compara con la última optimización y no compara un envío fallido o no disponible", async () => {
  const history = await activateWithSecrets();
  const { webview, postMessage, receive } = fakeWebview();
  let calls = 0;
  const optimize = async ({ prompt }: { prompt: string }) => {
    calls += 1;
    return calls === 1
      ? ({ status: "unchanged", original: prompt, optimized: prompt, reason: "no_counter" }) as OptimizationResult
      : optimizeSpaces({ prompt });
  };
  await view.openConversation({
    ...conversationDeps([simulated, { ...simulated, id: "otro", name: "Otro", status: "invalid" }],
      { ...endpoints, otro: "https://otro.invalid/chat" }),
    history, webview, optimize,
  });
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" }).reply(503, {});
  provider.get("https://proveedor.invalid").intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });

  await receive({ type: "send", text: "Revisa   esto", providerId: "simulado", model: "modelo-simulado" });
  await receive({ type: "retry", providerId: "otro", model: "modelo-simulado" });
  expect(postedTypes(postMessage)).not.toContain("comparison");
  await receive({ type: "retry", providerId: "simulado", model: "modelo-simulado" });

  const comparisons = postMessage.mock.calls.map(([message]) => message)
    .filter((message) => (message as { type: string }).type === "comparison");
  expect(comparisons).toEqual([{ type: "comparison", original: "Revisa   esto", optimized: "Revisa esto" }]);
  provider.assertNoPendingInterceptors();
});

it("HU05-T04: compara con lo que se envió y no muestra en claro una clave configurada antes del reintento", async () => {
  const a = catalogRoutes[1];
  const b = catalogRoutes[3];
  const c = catalogRoutes[2];
  const laterKey = "credencial-ficticia-para-rotacion";
  const { history, providers, receive, postMessage } = await openCatalogConversation({ optimize: optimizeSpaces });

  provider.get(a.origin).intercept({ path: a.path, method: "POST" }).reply(503, {});
  await receive({ type: "ready" });
  await receive({ type: "send", text: `Revisa   ${laterKey}`, providerId: a.id, model: a.model });
  await providers.updateApiKey(c.id, laterKey);
  matchCatalogRequest(b, /^Revisa <SECRET_API_KEY>$/).reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  await receive({ type: "select", providerId: b.id, model: b.model });
  await receive({ type: "retry", providerId: b.id, model: b.model });

  const comparisons = postMessage.mock.calls.map(([message]) => message)
    .filter((message) => (message as { type?: unknown }).type === "comparison");
  expect(comparisons).toEqual([{ type: "comparison", original: "Revisa   <SECRET_API_KEY>", optimized: "Revisa <SECRET_API_KEY>" }]);
  expect(JSON.stringify(comparisons)).not.toContain(laterKey);
  provider.assertNoPendingInterceptors();
});
