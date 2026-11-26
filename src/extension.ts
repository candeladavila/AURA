import { join } from "node:path";
import type * as vscode from "vscode";
import { runConnectivityCheck } from "./chat/sendPrompt";
import { ChatHistory } from "./chat/chatHistory";
import { SecretMapStore } from "./masking/secretMapStore";
import { ChatStore } from "./persistence/chatStore";

const cleanupIntervalMs = 60 * 60 * 1000;
let chatHistory: ChatHistory | undefined;
let cleanupTimer: NodeJS.Timeout | undefined;

type ActivationContext = {
  globalStorageUri: Pick<vscode.Uri, "fsPath">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">;
  subscriptions?: vscode.Disposable[];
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
