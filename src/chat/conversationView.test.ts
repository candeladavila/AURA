import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Memento } from "vscode";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import type { CatalogEntry, ProviderView } from "../providers/providersService";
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

async function activateWithSecrets() {
  const secrets = new Map<string, string>();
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
    credentials: { getApiKey: async () => "clave-ficticia" },
    providers: {
      listProviders: async () => providers.map((item) => ({ ...item, models: [...item.models] })),
      listCatalog: async () => catalog.map((item) => ({ ...item, models: [...item.models] })),
    },
    chatEndpoints,
    selections: new ChatSelections(memoryState()),
    openProviders: vi.fn(),
  };
}

function postedTypes(postMessage: ReturnType<typeof fakeWebview>["postMessage"]): unknown[] {
  return postMessage.mock.calls.map(([message]) => (message as { type?: unknown }).type);
}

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
  expect(webview.html).toContain("AURA CHAT");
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

  expect(postedTypes(postMessage)).toEqual(["accepted", "reply"]);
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
