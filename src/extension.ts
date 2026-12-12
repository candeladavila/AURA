import { join } from "node:path";
import type * as vscode from "vscode";
import { registerAccountCommands } from "./account/registerAccountCommands";
import { runConnectivityCheck } from "./chat/sendPrompt";
import { ChatHistory } from "./chat/chatHistory";
import { ChatSelections } from "./chat/chatSelections";
import { openConversation, registerConversationView } from "./chat/conversationView";
import { SecretStorageCredentialStore } from "./credentials/secretStorageCredentialStore";
import { SecretMapStore } from "./masking/secretMapStore";
import { ChatStore } from "./persistence/chatStore";
import { checkableProviders, createConnectionChecker } from "./providers/connectivityAdapter";
import { ProvidersService } from "./providers/providersService";
import { registerProvidersView } from "./providers/ui/providersView";
import { createMiniLmLevel } from "./routing/miniLmLevel";
import { createRouterFromSettings } from "./routing/routerFromSettings";
import { createProvidersViewHost } from "./providers/ui/vscodeHost";
import type { ReadHistory } from "./history/historyReader";
import type { RequestHistoryStore } from "./persistence/requestHistory";
import { registerHistoryView } from "./history/historyView";
import { createHistoryViewHost } from "./history/vscodeHost";

/**
 * Lectura del historial de peticiones que usa su vista (HU11-T03). Hasta que HU11-T02 conecte el
 * almacén en SQLite no hay nada que leer, así que la vista muestra su estado vacío. HU11-T02 solo
 * tiene que sustituir esta función por `readerFor(almacén)` de `history/historyReader.ts`.
 */
const readRequestHistory: ReadHistory = async () => [];

/**
 * Borrado del historial de peticiones al dar de baja la cuenta (HU06-T05). Hasta que HU11-T02 conecte el almacén
 * en SQLite no hay entradas que borrar. HU11-T02 solo tiene que sustituirlo por su almacén, que cumple el contrato.
 */
const requestHistoryDeletion: Pick<RequestHistoryStore, "deleteAll"> = { deleteAll: async () => undefined };

const cleanupIntervalMs = 60 * 60 * 1000;
/** Direcciones de chat de los proveedores con los que la conversación sabe hablar. */
let chatHistory: ChatHistory | undefined;
let cleanupTimer: NodeJS.Timeout | undefined;

type ActivationContext = {
  globalStorageUri: Pick<vscode.Uri, "fsPath">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">;
  subscriptions?: vscode.Disposable[];
  globalState?: Pick<vscode.Memento, "get" | "update">;
  extension?: { readonly packageJSON: unknown };
};

export async function activate(context: ActivationContext): Promise<ChatHistory> {
  const chatStore = await ChatStore.open(join(context.globalStorageUri.fsPath, "aura.sqlite"));
  const history = new ChatHistory(chatStore, new SecretMapStore(context.secrets));
  await history.clearExpiredMappings();
  chatHistory = history;
  cleanupTimer = setInterval(() => {
    void history.clearExpiredMappings().catch(() => undefined);
  }, cleanupIntervalMs).unref();
  if (context.subscriptions) {
    // El módulo `vscode` solo existe para `require` dentro de VS Code: un `import()` dinámico falla
    // al activar la extensión, y un import normal arriba rompería las pruebas que importan este archivo.
    const vscode: typeof import("vscode") = require("vscode");
    context.subscriptions.push(...registerAccountCommands(vscode, context.secrets, { chats: history, history: requestHistoryDeletion }));
    context.subscriptions.push(vscode.commands.registerCommand("aura.testOpenAIConnectivity", async () => {
      await runConnectivityCheck({
        secrets: context.secrets,
        prompt: () => vscode.window.showInputBox({
          title: "Comprobar conexión con OpenAI",
          prompt: "Introduce una API Key para comprobar la conexión. No se guardará.",
          password: true,
          ignoreFocusOut: true,
        }),
        show: (result) => {
          const messages = {
            valid: "La conexión con OpenAI es correcta.",
            invalid: "OpenAI ha rechazado la API Key.",
            network_error: "No se pudo conectar con OpenAI. Comprueba tu conexión a internet.",
            provider_error: "OpenAI ha devuelto un error inesperado.",
            credential_error: "No se pudo acceder a la API Key de OpenAI.",
            empty_key: "La API Key no puede estar vacía.",
          };
          if (result === "valid") void vscode.window.showInformationMessage(messages[result]);
          else void vscode.window.showErrorMessage(messages[result]);
        },
      });
    }));
    if (context.globalState) {
      const credentials = new SecretStorageCredentialStore(context.secrets);
      const service = new ProvidersService(
        context.globalState,
        credentials,
        createConnectionChecker(),
      );
      const providersChanged = new Set<() => unknown>();
      const onProvidersChanged = (listener: () => unknown) => {
        providersChanged.add(listener);
        return { dispose: () => { providersChanged.delete(listener); } };
      };
      context.subscriptions.push(...registerProvidersView(createProvidersViewHost(vscode), {
        service, checkableProviders,
        onProvidersChanged: () => { for (const listener of [...providersChanged]) listener(); },
      }));
      context.subscriptions.push(...registerHistoryView(createHistoryViewHost(vscode), {
        readHistory: readRequestHistory,
        chats: history,
        catalog: service,
      }));
      const selections = new ChatSelections(context.globalState);
      // Modo Auto (HU12-T02): los ajustes se leen en cada envío, así que un cambio vale sin reabrir el chat.
      const choosePair = createRouterFromSettings({
        read: (key) => vscode.workspace.getConfiguration("aura.routing").get(key),
        // Nivel 1 (#122): su modelo se descarga la primera vez que el modo Auto lo consulta.
        level1: createMiniLmLevel({ directory: join(context.globalStorageUri.fsPath, "models", "minilm") }),
      });
      const chatViewId = chatViewForManifest(context.extension?.packageJSON);
      await vscode.commands.executeCommand("setContext", "aura.secondarySidebar", chatViewId === "aura.chatRight");
      context.subscriptions.push(registerChatSidebar(
          vscode.window,
          (webview) => openConversation({
            history, providers: service, selections, choosePair,
            isAutoEnabled: () => vscode.workspace.getConfiguration("aura.routing").get("experimental") === true,
            openProviders: () => vscode.commands.executeCommand("aura.providers.focus"),
            webview,
          }),
          (message) => vscode.window.showErrorMessage(message),
          // La lista también se actualiza al cambiar los ajustes del modo Auto, para activarlo o desactivarlo en el chat.
          (listener) => {
            const providers = onProvidersChanged(listener);
            const settings = vscode.workspace.onDidChangeConfiguration((event) => {
              if (event.affectsConfiguration("aura.routing")) listener();
            });
            return { dispose: () => { providers.dispose(); settings.dispose(); } };
          },
          chatViewId,
        ));
      context.subscriptions.push(registerConversationView(vscode.commands, {
        open: () => vscode.commands.executeCommand(`${chatViewId}.focus`),
      }));
    }
  }
  return history;
}

interface ConversationPanel<W> {
  readonly webview: W;
  readonly visible: boolean;
  dispose(): unknown;
  onDidDispose(listener: () => unknown): unknown;
  onDidChangeViewState(listener: () => unknown): unknown;
}

interface OpenedConversation {
  dispose(): unknown;
  refresh(): Promise<void>;
}

type Subscribe = (listener: () => unknown) => { dispose(): unknown };

/** La contribución directa a la barra secundaria está disponible desde VS Code 1.106. */
export function chatViewForVersion(version: string): "aura.chat" | "aura.chatRight" {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return major > 1 || (major === 1 && minor >= 106) ? "aura.chatRight" : "aura.chat";
}

/** Cada variante registra solamente la vista incluida en su manifiesto. */
export function chatViewForManifest(manifest: unknown): "aura.chat" | "aura.chatRight" {
  const containers = (manifest as { contributes?: { viewsContainers?: { secondarySidebar?: Array<{ id?: string }> } } } | undefined)
    ?.contributes?.viewsContainers?.secondarySidebar;
  return containers?.some((container) => container.id === "auraChatContainer") ? "aura.chatRight" : "aura.chat";
}

/** Registra una conversación en la vista lateral y conserva su contexto mientras está oculta. */
export function registerChatSidebar(
  host: Pick<typeof vscode.window, "registerWebviewViewProvider">,
  open: (webview: vscode.Webview) => Promise<OpenedConversation>,
  showError: (message: string) => unknown,
  onProvidersChanged?: Subscribe,
  viewId: string = "aura.chat",
): vscode.Disposable {
  return host.registerWebviewViewProvider(viewId, {
    async resolveWebviewView(view) {
      view.webview.options = { enableScripts: true };
      let closed = false;
      let conversation: OpenedConversation | undefined;
      let subscription: { dispose(): unknown } | undefined;
      view.onDidDispose(() => { closed = true; conversation?.dispose(); subscription?.dispose(); });
      try {
        conversation = await open(view.webview);
        if (closed) { conversation.dispose(); return; }
        const opened = conversation;
        const refresh = () => { void opened.refresh().catch(() => undefined); };
        view.onDidChangeVisibility(() => { if (view.visible) refresh(); });
        subscription = onProvidersChanged?.(refresh);
      } catch {
        void showError("No se pudo abrir la conversación.");
      }
    },
  }, { webviewOptions: { retainContextWhenHidden: true } });
}

/** El panel conserva su contenido al ocultarlo: el borrador, los mensajes y el reintento siguen ahí al volver. */
const conversationPanelOptions = { enableScripts: true, retainContextWhenHidden: true } as const;

/**
 * Abre la conversación en un panel: si falla, lo cierra y avisa. Vuelve a enviar la lista de parejas cuando el panel
 * vuelve a estar visible y cuando cambian los proveedores. Al cerrarlo, deja de escuchar la webview y esos cambios.
 */
export async function openConversationPanel<W>(
  createPanel: (options: typeof conversationPanelOptions) => ConversationPanel<W>,
  open: (webview: W) => Promise<OpenedConversation>,
  showError: (message: string) => unknown,
  onProvidersChanged?: Subscribe,
): Promise<void> {
  let panel: ConversationPanel<W> | undefined;
  let closed = false;
  let conversation: OpenedConversation | undefined;
  let providersSubscription: { dispose(): unknown } | undefined;
  try {
    panel = createPanel(conversationPanelOptions);
    // Se registra antes de esperar: el panel puede cerrarse mientras se abre la conversación.
    panel.onDidDispose(() => {
      closed = true;
      conversation?.dispose();
      providersSubscription?.dispose();
    });
    conversation = await open(panel.webview);
    if (closed) {
      conversation.dispose();
      return;
    }
    const opened = conversation;
    const refresh = () => { void opened.refresh().catch(() => undefined); };
    const visiblePanel = panel;
    visiblePanel.onDidChangeViewState(() => { if (visiblePanel.visible) refresh(); });
    providersSubscription = onProvidersChanged?.(refresh);
  } catch {
    panel?.dispose();
    void showError("No se pudo abrir la conversación.");
  }
}

export async function deactivate(): Promise<void> {
  clearInterval(cleanupTimer);
  cleanupTimer = undefined;
  const history = chatHistory;
  chatHistory = undefined;
  await history?.close();
}
