import * as assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as vscode from "vscode";
import { toProviderItem } from "../../providers/ui/providerItem";
import { createProvidersViewHost } from "../../providers/ui/vscodeHost";
import { toHistoryItem } from "../../history/historyItem";
import { createHistoryViewHost } from "../../history/vscodeHost";
import { openConversation } from "../../chat/conversationView";
import type { ChatHistory } from "../../chat/chatHistory";
import { transportKind } from "../../account/selectTransport";
import { ChatSelections } from "../../chat/chatSelections";
import { SecretStorageCredentialStore } from "../../credentials/secretStorageCredentialStore";
import { ProvidersService } from "../../providers/providersService";

const manifest = JSON.parse(readFileSync(resolve(__dirname, "../../../package.json"), "utf8"));
const extensionId = `${manifest.publisher ?? "undefined_publisher"}.${manifest.name}`;
const fakeKey = "sk-test-FAKE-000000000000a1b2";

type Check = [name: string, run: () => Promise<void> | void];

/** Da tiempo a VS Code a mostrar el siguiente paso de un QuickPick o InputBox. */
function pause(ms = 500): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Falla si la operación no termina a tiempo, en vez de dejar la prueba colgada. */
async function withTimeout<T>(operation: Thenable<T>, message: string, ms = 5000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  try {
    return await Promise.race([Promise.resolve(operation), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Memento en memoria para no tocar el estado global del perfil de pruebas. */
function memoryState(): { get<T>(key: string, fallback?: T): T | undefined; update(key: string, value: unknown): Promise<void> } {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string, fallback?: T) => (values.has(key) ? values.get(key) as T : fallback),
    update: async (key, value) => { values.set(key, value); },
  };
}

/** SecretStorage en memoria: las claves ficticias no llegan al almacén cifrado del perfil de pruebas. */
function memorySecrets() {
  const values = new Map<string, string>();
  return {
    get: async (key: string) => values.get(key),
    store: async (key: string, value: string) => { values.set(key, value); },
    delete: async (key: string) => { values.delete(key); },
  };
}

interface ProviderRequest {
  url: string;
  authorization: string | null;
  body: { model: string; messages: { role: string; content: string }[] };
}

/** Proveedor simulado: sustituye `fetch`, guarda cada petición y contesta como un chat compatible con OpenAI. */
function simulatedProvider(reply: string): { requests: ProviderRequest[]; restore(): void } {
  const requests: ProviderRequest[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({
      url: String(input),
      authorization: new Headers(init?.headers).get("Authorization"),
      body: JSON.parse(String(init?.body)),
    });
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return { requests, restore: () => { globalThis.fetch = original; } };
}

const openAIKey = "sk-test-FAKE-openai-0000000000000000";
const anthropicKey = "sk-test-FAKE-anthropic-00000000000000";
const manualEndpoints = {
  openai: "https://openai.simulado.invalid/v1/chat/completions",
  anthropic: "https://anthropic.simulado.invalid/v1/chat/completions",
};

type ManualChoiceChat = Awaited<ReturnType<typeof manualChoiceConversation>>;

/**
 * Conversación abierta en un panel real de VS Code con dos proveedores configurados (OpenAI y Anthropic).
 * `deliver` hace de webview: entrega a la conversación los mensajes que enviaría el selector.
 */
async function manualChoiceConversation(history: ChatHistory) {
  const credentials = new SecretStorageCredentialStore(memorySecrets());
  const service = new ProvidersService(memoryState(), credentials, async () => ({ ok: true }));
  await service.addProvider("openai", ["gpt-4.1"], openAIKey);
  await service.addProvider("anthropic", ["claude-haiku-4-5-20251001"], anthropicKey);
  const panel = vscode.window.createWebviewPanel("aura.chat.test", "Chat de prueba", vscode.ViewColumn.Active, { enableScripts: true });
  const posted: { type: string; [field: string]: unknown }[] = [];
  let listener: ((message: unknown) => unknown) | undefined;
  try {
    const conversation = await openConversation({
      history, providers: service, chatEndpoints: manualEndpoints,
      selections: new ChatSelections(memoryState()),
      openProviders: () => undefined,
      webview: {
        get html() { return panel.webview.html; },
        set html(value: string) { panel.webview.html = value; },
        postMessage: (message) => {
          posted.push(message as (typeof posted)[number]);
          return panel.webview.postMessage(message);
        },
        onDidReceiveMessage: (received) => {
          listener = received;
          return panel.webview.onDidReceiveMessage(received);
        },
      },
    });
    return {
      service, posted,
      deliver: async (message: unknown) => { await listener?.(message); },
      close: () => { conversation.dispose(); panel.dispose(); },
    };
  } catch (error) {
    panel.dispose();
    throw error;
  }
}

/**
 * Abre la conversación de elección manual con el proveedor simulado, elige `pair` en el selector y ejecuta
 * `body`. Al terminar, cierra el panel y devuelve `fetch` a su estado original, también si la prueba falla.
 */
async function withManualChoice(
  reply: string,
  pair: { providerId: string; model: string },
  body: (chat: ManualChoiceChat, requests: ProviderRequest[]) => Promise<void>,
): Promise<void> {
  const extension = vscode.extensions.getExtension<ChatHistory>(extensionId);
  assert.ok(extension, "no se encuentra la extensión");
  const chat = await manualChoiceConversation(await extension.activate());
  try {
    const provider = simulatedProvider(reply);
    try {
      await chat.deliver({ type: "ready" });
      await chat.deliver({ type: "select", ...pair });
      await body(chat, provider.requests);
    } finally {
      provider.restore();
    }
  } finally {
    chat.close();
  }
}

const checks: Check[] = [
  ["HU04-T03: abre la vista de incidencias y registra sus acciones de filtro", async () => {
    const extension = vscode.extensions.getExtension(extensionId);
    assert.ok(extension);
    await extension.activate();
    const commands = await vscode.commands.getCommands();
    for (const id of ["aura.incidents.open", "aura.incidents.focus", "aura.incidents.filter", "aura.incidents.clearFilter"]) {
      assert.ok(commands.includes(id), id);
    }
    await withTimeout(vscode.commands.executeCommand("aura.incidents.open"), "No se abrió la vista de incidencias.");
  }],
  ["la extensión se activa sin errores", async () => {
    const extension = vscode.extensions.getExtension(extensionId);
    assert.ok(extension, "no se encuentra la extensión");
    await extension.activate();
    assert.equal(extension.isActive, true);
  }],

  ["la extensión registra el comando para abrir un chat", async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes("aura.chat.open"), "falta el comando aura.chat.open");
  }],

  ["la extensión registra los comandos de cuenta (HU01-T03, HU06-T01)", async () => {
    const commands = await vscode.commands.getCommands(true);
    for (const command of ["aura.account.create", "aura.account.login", "aura.account.logout", "aura.account.delete"]) {
      assert.ok(commands.includes(command), `falta el comando ${command}`);
    }
  }],

  ["la extensión registra el comando para modificar la cuenta (HU08-T02)", async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes("aura.account.edit"), "falta el comando aura.account.edit");
  }],

  ["la extensión registra el comando de recuperación de contraseña (HU13-T02)", async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes("aura.account.recoverPassword"), "falta el comando aura.account.recoverPassword");
  }],

  ["los comandos de cuenta eligen el transporte que confía en los certificados del sistema (HU01-T03)", () => {
    // VS Code 1.95 (la versión mínima) no adapta fetch a los certificados del sistema; las versiones recientes sí.
    const expected = vscode.version === "1.95.0" ? "node:https" : "fetch";
    assert.equal(transportKind(vscode.workspace.getConfiguration("http")), expected);
  }],

  ["la conversación se abre en una webview real de VS Code", async () => {
    const extension = vscode.extensions.getExtension<ChatHistory>(extensionId);
    assert.ok(extension, "no se encuentra la extensión");
    const history = await extension.activate();
    const panel = vscode.window.createWebviewPanel("aura.chat.test", "Chat de prueba", vscode.ViewColumn.Active, { enableScripts: true });
    try {
      const listener = await openConversation({
        history, webview: panel.webview,
        providers: {
          listProviders: async () => [], listCatalog: async () => [], readChatApiKeys: async () => new Map(),
        },
        chatEndpoints: { simulado: "https://proveedor.invalid/chat" },
        selections: { get: () => undefined, remember: async () => {}, initialPair: () => undefined },
        openProviders: () => undefined,
      });
      assert.match(panel.webview.html, /Chat de AURA/);
      assert.match(panel.webview.html, /Content-Security-Policy/);
      listener.dispose();
    } finally {
      panel.dispose();
    }
  }],

  ["HU07-T03: la petición llega al proveedor y al modelo elegidos en el selector", async () => {
    const pair = { providerId: "anthropic", model: "claude-haiku-4-5-20251001" };
    await withManualChoice("Respuesta de Anthropic simulada", pair, async (chat, requests) => {
      assert.deepEqual(chat.posted.filter((message) => message.type === "selection").at(-1)?.selected, pair);

      await chat.deliver({ type: "send", text: "Explica qué es un proxy", ...pair });

      assert.equal(requests.length, 1, "debe enviarse una sola petición");
      const [request] = requests;
      assert.equal(request.url, manualEndpoints.anthropic);
      assert.equal(request.body.model, "claude-haiku-4-5-20251001");
      assert.equal(request.authorization, `Bearer ${anthropicKey}`);
      assert.deepEqual(chat.posted.find((message) => message.type === "reply"), {
        type: "reply", text: "Respuesta de Anthropic simulada",
      });
    });
  }],

  ["HU07-T03: si el proveedor elegido deja de estar disponible, avisa y no envía nada", async () => {
    const pair = { providerId: "openai", model: "gpt-4.1" };
    await withManualChoice("No debe pedirse", pair, async (chat, requests) => {
      await chat.service.deleteProvider("openai");

      await chat.deliver({ type: "send", text: "Explica qué es un proxy", ...pair });

      assert.equal(requests.length, 0, "no debe llegar ninguna petición al proveedor");
      assert.deepEqual(chat.posted.find((message) => message.type === "unavailable"), {
        type: "unavailable",
        message: "OpenAI · gpt-4.1 ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.",
      });
      const selection = chat.posted.filter((message) => message.type === "selection").at(-1);
      assert.equal(selection?.selected, undefined, "la pareja no disponible sigue elegida");
      assert.ok(!JSON.stringify(selection?.pairs).includes("openai"), "OpenAI sigue en la lista");
      assert.equal(chat.posted.some((message) => message.type === "accepted" || message.type === "reply"), false);
    });
  }],

  ["HU07-T03: lo que llega al proveedor elegido va enmascarado", async () => {
    const pair = { providerId: "openai", model: "gpt-4.1" };
    const secret = "sk-proj-FAKEintegracionHU07T03000000000000";
    await withManualChoice("Revisado", pair, async (chat, requests) => {
      await chat.deliver({ type: "send", text: `Mi clave es ${secret}, ¿está bien escrita?`, ...pair });

      assert.equal(requests.length, 1, "debe enviarse una sola petición");
      const [request] = requests;
      assert.equal(request.url, manualEndpoints.openai);
      assert.ok(!JSON.stringify(request.body).includes(secret), "el secreto llegó en claro al proveedor");
      assert.match(request.body.messages[0].content, /^Mi clave es <SECRET_[0-9a-f-]{36}_1>, ¿está bien escrita\?$/);
    });
  }],

  ["el comando abre la vista lateral del chat sin preguntar antes por la pareja", async () => {
    const extension = vscode.extensions.getExtension<ChatHistory>(extensionId);
    assert.ok(extension, "no se encuentra la extensión");
    const history = await extension.activate();
    const before = history.listChats().length;
    const commands = await vscode.commands.getCommands(true);
    const [major = 0, minor = 0] = vscode.version.split(".").map(Number);
    const viewId = major > 1 || (major === 1 && minor >= 106) ? "aura.chatRight" : "aura.chat";
    if (viewId === "aura.chat") {
      assert.equal(extension.packageJSON.contributes.viewsContainers.secondarySidebar, undefined,
        "la variante antigua no debe declarar la API experimental de la barra secundaria");
    }
    assert.ok(commands.includes(`${viewId}.focus`), "no se registró la vista lateral del chat");
    await withTimeout(
      vscode.commands.executeCommand("aura.chat.open"),
      "aura.chat.open no terminó: no debe preguntar por la pareja antes de abrir el chat",
    );
    await withTimeout(vscode.commands.executeCommand(`${viewId}.focus`), "no se pudo enfocar la vista lateral");
    await pause();
    if (viewId === "aura.chatRight") {
      assert.equal(history.listChats().length, before, "abrir el historial no debe crear un chat vacío");
    } else {
      assert.ok(history.listChats().length > before, "la vista compatible no cargó una conversación");
    }
    const tab = vscode.window.tabGroups.all.flatMap((group) => group.tabs).find((item) => item.label === "AURA Chat");
    assert.equal(tab, undefined, "el chat no debe ocupar una pestaña del editor");
  }],

  ["el contenedor AURA y la vista de Inicio se pueden abrir", async () => {
    await vscode.commands.executeCommand("workbench.view.extension.aura");
    await vscode.commands.executeCommand("aura.home.focus");
  }],

  ["cada proveedor se muestra como un TreeItem real con la clave enmascarada", () => {
    const host = createProvidersViewHost(vscode);
    const item = toProviderItem({
      id: "openai",
      name: "OpenAI",
      models: ["gpt-4.1"],
      status: "valid",
      maskedApiKey: "••••••••a1b2",
    });

    const treeItem = host.toTreeItem(item);

    assert.ok(treeItem instanceof vscode.TreeItem, "no es un TreeItem de VS Code");
    assert.equal(treeItem.id, "openai");
    assert.equal(treeItem.label, "OpenAI");
    assert.equal(treeItem.description, "••••••••a1b2");
    assert.equal(treeItem.contextValue, "provider");
    assert.equal(treeItem.collapsibleState, vscode.TreeItemCollapsibleState.None);
    assert.ok(treeItem.iconPath instanceof vscode.ThemeIcon, "el icono no es un icono del tema");
    assert.equal(treeItem.iconPath.id, "pass");
    assert.equal(treeItem.accessibilityInformation?.label, "OpenAI, conexión correcta, clave terminada en a1b2");
    assert.equal(treeItem.tooltip, item.tooltip);
    assert.ok(!JSON.stringify(treeItem).includes(fakeKey));
  }],

  ["la vista registra sus cinco comandos al activarse", async () => {
    const commands = await vscode.commands.getCommands(true);
    const expected = ["aura.providers.add", "aura.providers.refresh", "aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete"];
    for (const command of expected) {
      assert.ok(commands.includes(command), `falta el comando ${command}`);
    }
  }],

  ["actualizar proveedores funciona con Inicio visible", async () => {
    await vscode.commands.executeCommand("aura.home.focus");
    await withTimeout(vscode.commands.executeCommand("aura.providers.refresh"), "Actualizar no termina");
  }],

  ["Probar conexión, Editar y Eliminar sin proveedor seleccionado no hacen nada", async () => {
    await withTimeout(vscode.commands.executeCommand("aura.providers.testConnection"), "Probar conexión no termina");
    await withTimeout(vscode.commands.executeCommand("aura.providers.edit"), "Editar no termina");
    await withTimeout(vscode.commands.executeCommand("aura.providers.delete"), "Eliminar no termina");
  }],

  // VS Code no ofrece una API para saber qué paso de un QuickPick está abierto ni para escribir en un
  // InputBox: esta comprobación solo garantiza que el alta se abre y que Esc la termina sin errores.
  // El recorrido de los pasos lo cubren las pruebas unitarias de addProviderFlow.
  ["el alta se abre en VS Code real y Esc la cancela sin errores", async () => {
    const done = vscode.commands.executeCommand("aura.providers.add");
    await pause();
    await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    await pause();
    await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    await pause();
    await vscode.commands.executeCommand("workbench.action.closeQuickOpen");
    await withTimeout(done, "el alta no termina al pulsar Esc");
  }],

  ["un proveedor sin clave se muestra con aviso y sin ningún carácter de clave", () => {
    const treeItem = createProvidersViewHost(vscode).toTreeItem(
      toProviderItem({ id: "openai", name: "OpenAI", models: ["gpt-4.1"], status: "unchecked" }),
    );

    assert.ok(treeItem instanceof vscode.TreeItem, "no es un TreeItem de VS Code");
    assert.equal(treeItem.description, "Sin API Key");
    assert.ok(treeItem.iconPath instanceof vscode.ThemeIcon, "el icono no es un icono del tema");
    assert.equal(treeItem.iconPath.id, "warning");
  }],

  ["HU11-T03: la vista del historial se abre en el contenedor AURA con sus comandos", async () => {
    await vscode.commands.executeCommand("workbench.view.extension.aura");
    await vscode.commands.executeCommand("aura.history.focus");
    const commands = await vscode.commands.getCommands(true);
    for (const command of ["aura.history.refresh", "aura.history.clearSensitiveData"]) {
      assert.ok(commands.includes(command), `falta el comando ${command}`);
    }
    await withTimeout(vscode.commands.executeCommand("aura.history.refresh"), "Actualizar no termina");
    await withTimeout(vscode.commands.executeCommand("aura.history.clearSensitiveData"), "Borrar sin fila no termina");
  }],

  ["HU11-T04: los filtros del historial están en la barra de título de la vista y Quitar filtros funciona", async () => {
    const commands = await vscode.commands.getCommands(true);
    for (const command of ["aura.history.filter", "aura.history.clearFilters"]) {
      assert.ok(commands.includes(command), `falta el comando ${command}`);
    }
    const contributes = manifest.contributes as {
      commands: { command: string; title: string }[];
      menus: Record<string, { command: string; when?: string }[]>;
      viewsWelcome: { view: string; contents: string; when: string }[];
    };
    const titles = new Map(contributes.commands.map(({ command, title }) => [command, title]));
    assert.equal(titles.get("aura.history.filter"), "Filtrar historial…");
    assert.equal(titles.get("aura.history.clearFilters"), "Quitar filtros");
    const titleBar = contributes.menus["view/title"] ?? [];
    assert.ok(titleBar.some(({ command, when }) => command === "aura.history.filter" && when === "view == aura.history"),
      "Filtrar historial… no está en la barra de título de la vista");
    assert.ok(titleBar.some(({ command, when }) => command === "aura.history.clearFilters" && when === "view == aura.history && aura.history.filtered"),
      "Quitar filtros no está en la barra de título solo con filtros activos");
    assert.ok(contributes.viewsWelcome.some(({ view, when, contents }) =>
      view === "aura.history" && when === "aura.history.noMatches" && contents.startsWith("Ninguna petición cumple los filtros.")),
    "falta el mensaje de la vista sin resultados");
    await withTimeout(vscode.commands.executeCommand("aura.history.clearFilters"), "Quitar filtros no termina");
  }],

  ["HU11-T03: cada petición del historial se muestra como un TreeItem real", () => {
    const item = toHistoryItem({
      id: "envio-1",
      chatId: "chat-1",
      sentAt: Date.UTC(2026, 11, 11, 14, 5),
      pair: { providerId: "openai", model: "gpt-4.1-mini" },
      tokens: { input: 20, output: 5, total: 25 },
      detections: [{ type: "github-token", count: 2 }],
    }, { providerName: "OpenAI", chatTitle: "Nuevo chat" });

    const treeItem = createHistoryViewHost(vscode).toTreeItem(item);

    assert.ok(treeItem instanceof vscode.TreeItem, "no es un TreeItem de VS Code");
    assert.equal(treeItem.id, "envio-1");
    assert.equal(treeItem.label, item.label);
    assert.equal(treeItem.description, "OpenAI · gpt-4.1-mini · 25 tokens · 2 datos sensibles");
    assert.equal(treeItem.tooltip, item.tooltip);
    assert.equal(treeItem.contextValue, "historyEntry");
    assert.equal(treeItem.collapsibleState, vscode.TreeItemCollapsibleState.None);
    assert.ok(treeItem.iconPath instanceof vscode.ThemeIcon, "el icono no es un icono del tema");
    assert.equal(treeItem.iconPath.id, "shield");
    assert.equal(treeItem.accessibilityInformation?.label, item.accessibilityLabel);
  }],
];

/** Punto de entrada que llama `@vscode/test-electron` dentro de VS Code. */
export async function run(): Promise<void> {
  let failures = 0;
  for (const [name, check] of checks) {
    try {
      await check();
      console.log(`  ✓ ${name}`);
    } catch (error) {
      failures++;
      console.log(`  × ${name}`);
      let detail = String(error);
      if (error instanceof Error) detail = error.message;
      console.log(`    ${detail}`);
    }
  }
  console.log(`\n  ${checks.length - failures} correctas, ${failures} fallidas (${checks.length} en total)`);
  if (failures > 0) throw new Error(`${failures} pruebas de integración fallidas`);
}
