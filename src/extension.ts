import { join } from "node:path";
import { registerHomeView } from "./home/homeView";
import type * as vscode from "vscode";
import { connectAccount, isAccountSignedIn, registerAccountCommands, registerIncidentsView } from "./account/registerAccountCommands";
import { accountSessionStorageKey } from "./account/accountSession";
import { createIncidentReporter } from "./account/secretIncidents";
import { localAccountDataOf } from "./account/localAccountData";
import { runConnectivityCheck } from "./chat/sendPrompt";
import { ChatHistory } from "./chat/chatHistory";
import { ChatSelections, deleteChat } from "./chat/chatSelections";
import { openConversation, registerConversationView } from "./chat/conversationView";
import type { ManageChatAction, SavedChatAction } from "./chat/selectorMessages";
import { SecretStorageCredentialStore } from "./credentials/secretStorageCredentialStore";
import { SecretMapStore } from "./masking/secretMapStore";
import { ChatStore } from "./persistence/chatStore";
import { checkableProviders, createConnectionChecker } from "./providers/connectivityAdapter";
import { ProvidersService } from "./providers/providersService";
import { MonthlyBudget } from "./providers/monthlyBudget";
import { configureMonthlyBudget } from "./providers/ui/monthlyBudgetFlow";
import { supportsMonthlySpend } from "./providers/monthlySpend";
import { ChatGptPlan, readSubscriptionUsage } from "./providers/subscriptionClients";
import { runChatGptAction, type ChatGptAction } from "./providers/ui/chatGptPlanFlow";
import { registerProvidersView } from "./providers/ui/providersView";
import { createMiniLmLevel } from "./routing/miniLmLevel";
import { createRouterFromSettings } from "./routing/routerFromSettings";
import { createProvidersViewHost } from "./providers/ui/vscodeHost";
import { readerFor } from "./history/historyReader";
import { registerHistoryView } from "./history/historyView";
import { createHistoryViewHost } from "./history/vscodeHost";

const cleanupIntervalMs = 60 * 60 * 1000;
/** Direcciones de chat de los proveedores con los que la conversación sabe hablar. */
let chatHistory: ChatHistory | undefined;
let cleanupTimer: NodeJS.Timeout | undefined;
let incidentReporter: ReturnType<typeof createIncidentReporter> | undefined;

type ActivationContext = {
  globalStorageUri: Pick<vscode.Uri, "fsPath">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete"> & Partial<Pick<vscode.SecretStorage, "onDidChange">>;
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
    let account: ReturnType<typeof connectAccount> | undefined;
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("aura.accounts.url") || event.affectsConfiguration("http.fetchAdditionalSupport")) {
        account = undefined;
      }
    }));
    const incidents = createIncidentReporter(chatStore.incidentQueue, async () => {
      const { client, session } = account ??= connectAccount(vscode, context.secrets);
      const token = await session.currentToken();
      return token ? { token, send: (incident) => client.recordIncident(token, incident) } : undefined;
    });
    incidentReporter = incidents;
    void incidents.retry();
    // La marca de borrado pendiente de la baja vive en `globalState`, que VS Code siempre proporciona (HU06-T05).
    if (context.globalState) {
      context.subscriptions.push(...registerAccountCommands(vscode, context.secrets, {
        ...localAccountDataOf(history), clearPendingIncidents: incidents.clear,
      }, context.globalState));
      context.subscriptions.push(...registerIncidentsView(vscode, {
        async read(range) {
          const current = account ??= connectAccount(vscode, context.secrets);
          const token = await current.session.currentToken();
          if (!token || account !== current) return undefined;
          const entries = await current.client.listIncidents(token, range);
          return account === current && await current.session.currentToken() === token ? entries : undefined;
        },
        onSessionChanged(listener) {
          const secrets = context.secrets.onDidChange?.(({ key }) => {
            if (key === accountSessionStorageKey) listener();
          });
          const settings = vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration("aura.accounts.url") || event.affectsConfiguration("http.fetchAdditionalSupport")) listener();
          });
          return { dispose() { secrets?.dispose(); settings.dispose(); } };
        },
      }));
    }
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
      const billing = new MonthlyBudget(context.secrets);
      const chatGpt = new ChatGptPlan(context.secrets);
      const subscriptionSupported = () => !vscode.env.remoteName && vscode.workspace.isTrusted;
      const localSubscriptionSecrets = async () => subscriptionSupported() ? chatGpt.protectedValues() : [];
      const openChatGptUsage = () => vscode.env.openExternal(vscode.Uri.parse("https://chatgpt.com/settings/usage"));
      const service = new ProvidersService(
        context.globalState,
        credentials,
        createConnectionChecker(),
        async (id) => { if (supportsMonthlySpend(id)) await billing.remove(id); },
      );
      const providersChanged = new Set<() => unknown>();
      const onProvidersChanged = (listener: () => unknown) => {
        providersChanged.add(listener);
        return { dispose: () => { providersChanged.delete(listener); } };
      };
      let chatGptActionPending = false;
      const actOnChatGpt = async (action: ChatGptAction) => {
        if (!subscriptionSupported() || chatGptActionPending) return;
        chatGptActionPending = true;
        try {
          await runChatGptAction(vscode, chatGpt, action);
          for (const listener of [...providersChanged]) listener();
        } finally { chatGptActionPending = false; }
      };
      const canConnectChatGpt = () => subscriptionSupported()
        ? chatGpt.view().then((connection) => connection === undefined, () => false)
        : Promise.resolve(false);
      context.subscriptions.push(...registerProvidersView(createProvidersViewHost(vscode), {
        service, checkableProviders,
        chatGpt: { canConnect: canConnectChatGpt, connect: async () => {
          if (await canConnectChatGpt()) await actOnChatGpt("connect");
        } },
        onProvidersChanged: () => { for (const listener of [...providersChanged]) listener(); },
      }));
      context.subscriptions.push(...registerHistoryView(createHistoryViewHost(vscode), {
        readHistory: readerFor({ list: (filter) => history.listRequests(filter) }),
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
      async function manageChat(action: ManageChatAction): Promise<boolean> {
        const chat = history.listChats().find(({ id }) => id === action.chatId);
        if (!chat) return false;
        if (action.type === "deleteChat") {
          const choice = await vscode.window.showWarningMessage(
            `¿Eliminar «${chat.title}»?`,
            { modal: true, detail: "Se eliminarán sus mensajes y las peticiones asociadas." },
            "Eliminar",
          );
          if (choice !== "Eliminar") return false;
          await deleteChat(history, selections, chat.id);
          await vscode.commands.executeCommand("aura.history.refresh");
          return true;
        }
        const title = await vscode.window.showInputBox({
          title: "Renombrar conversación",
          value: chat.title,
          validateInput: (value) => value.trim() ? undefined : "Escribe un nombre para la conversación.",
        });
        if (!title?.trim() || title.trim() === chat.title) return false;
        return history.renameChat(chat.id, title, [
          ...(await service.readChatApiKeys()).values(), ...await localSubscriptionSecrets(),
        ]);
      }

      const sidebar = registerChatSidebar(
          vscode.window,
          (webview) => openConversation({
            history, providers: service, selections, choosePair,
            subscription: {
              view: async () => subscriptionSupported() ? chatGpt.view() : undefined,
              accessToken: async () => subscriptionSupported() ? chatGpt.accessToken() : undefined,
              protectedValues: localSubscriptionSecrets,
            },
            manageSubscription: openChatGptUsage,
            sidebarHistory: history, startWithHistory: chatViewId === "aura.chatRight", manageChat,
            reportIncidents: incidents.report,
            isAutoEnabled: () => vscode.workspace.getConfiguration("aura.routing").get("experimental") === true,
            openProviders: () => vscode.commands.executeCommand("aura.home.focus"),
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
        );
      context.subscriptions.push(sidebar, ...registerHomeView(vscode, {
        listProviders: () => service.listProviders(),
        listChats: () => history.listChats(),
        onChanged: onProvidersChanged,
        onChatsChanged: (listener) => history.onChatsChanged(listener),
        billing: {
          read: (provider) => billing.read(provider),
          configure: (provider) => configureMonthlyBudget(vscode.window, billing, provider,
            async () => (await service.listProviders()).some(({ id }) => id === provider)),
        },
        subscriptions: {
          read: (provider) => subscriptionSupported() ? readSubscriptionUsage(provider) : Promise.resolve({ status: "unsupported" }),
          manage: (provider) => provider === "chatgpt" ? openChatGptUsage()
            : vscode.env.openExternal(vscode.Uri.parse("https://claude.ai/settings/usage")),
          chatGpt: {
            supported: subscriptionSupported,
            view: () => chatGpt.view(),
            act: actOnChatGpt,
          },
        },
        async onChatAction(action) {
          try {
            if (action.type === "openChat") await vscode.commands.executeCommand(`${chatViewId}.focus`);
            if (await sidebar.runChatAction(action)) return;
            if (action.type === "openChat") throw new Error("Vista de chat no disponible");
            await manageChat(action);
          } catch {
            void vscode.window.showErrorMessage("No se pudo completar la acción sobre la conversación.");
          }
        },
        isSignedIn: () => isAccountSignedIn(vscode, context.secrets),
        guestState: context.globalState,
      }));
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
  runChatAction?(action: SavedChatAction): Promise<void>;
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
): vscode.Disposable & { runChatAction(action: SavedChatAction): Promise<boolean> } {
  let current: Promise<OpenedConversation> | undefined;
  const registration = host.registerWebviewViewProvider(viewId, {
    async resolveWebviewView(view) {
      view.webview.options = { enableScripts: true };
      let closed = false;
      let conversation: OpenedConversation | undefined;
      let subscription: { dispose(): unknown } | undefined;
      const opening = open(view.webview);
      current = opening;
      view.onDidDispose(() => {
        closed = true;
        if (current === opening) current = undefined;
        conversation?.dispose();
        subscription?.dispose();
      });
      try {
        conversation = await opening;
        if (closed) { conversation.dispose(); return; }
        const opened = conversation;
        const refresh = () => { void opened.refresh().catch(() => undefined); };
        view.onDidChangeVisibility(() => { if (view.visible) refresh(); });
        subscription = onProvidersChanged?.(refresh);
      } catch {
        if (current === opening) current = undefined;
        void showError("No se pudo abrir la conversación.");
      }
    },
  }, { webviewOptions: { retainContextWhenHidden: true } });
  return {
    dispose: () => registration.dispose(),
    async runChatAction(action) {
      const conversation = await current;
      if (!conversation?.runChatAction) return false;
      await conversation.runChatAction(action);
      return true;
    },
  };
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
  const incidents = incidentReporter;
  incidentReporter = undefined;
  clearInterval(cleanupTimer);
  cleanupTimer = undefined;
  const history = chatHistory;
  chatHistory = undefined;
  await incidents?.shutdown();
  await history?.close();
}
