import { join } from "node:path";
import type * as vscode from "vscode";
import { runConnectivityCheck } from "./chat/sendPrompt";
import { ChatHistory } from "./chat/chatHistory";
import { openConfiguredConversation, registerConversationView } from "./chat/conversationView";
import { SecretStorageCredentialStore } from "./credentials/secretStorageCredentialStore";
import { SecretMapStore } from "./masking/secretMapStore";
import { ChatStore } from "./persistence/chatStore";
import { checkableProviders, createConnectionChecker } from "./providers/connectivityAdapter";
import { ProvidersService } from "./providers/providersService";
import { registerProvidersView } from "./providers/ui/providersView";
import { createProvidersViewHost } from "./providers/ui/vscodeHost";

const cleanupIntervalMs = 60 * 60 * 1000;
let chatHistory: ChatHistory | undefined;
let cleanupTimer: NodeJS.Timeout | undefined;

type ActivationContext = {
  globalStorageUri: Pick<vscode.Uri, "fsPath">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">;
  subscriptions?: vscode.Disposable[];
  globalState?: Pick<vscode.Memento, "get" | "update">;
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
      context.subscriptions.push(...registerProvidersView(createProvidersViewHost(vscode), { service, checkableProviders }));
      context.subscriptions.push(registerConversationView(vscode.commands, {
        open: async () => {
          try {
            const providers = await service.listProviders();
            const catalog = await service.listCatalog();
            const endpoints = Object.fromEntries(catalog.flatMap(({ id, chat }) => chat ? [[id, chat] as const] : []));
            const listener = await openConfiguredConversation({
              history, credentials, providers, endpoints,
              select: (items) => vscode.window.showQuickPick(items, { title: "Selecciona proveedor y modelo" }),
              showError: (message) => vscode.window.showErrorMessage(message),
              createWebview: () => {
                const panel = vscode.window.createWebviewPanel("aura.chat", "AURA Chat", vscode.ViewColumn.Beside, { enableScripts: true });
                context.subscriptions?.push(panel);
                return panel.webview;
              },
            });
            if (listener) context.subscriptions?.push(listener);
          } catch {
            void vscode.window.showErrorMessage("No se pudo abrir la conversación.");
          }
        },
      }));
    }
  }
  return history;
}

export async function deactivate(): Promise<void> {
  clearInterval(cleanupTimer);
  cleanupTimer = undefined;
  const history = chatHistory;
  chatHistory = undefined;
  await history?.close();
}
