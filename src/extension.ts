import { join } from "node:path";
import * as vscode from "vscode";
import { runConnectivityCheck } from "./chat/sendPrompt";
import { ChatStore } from "./persistence/chatStore";

let chatStore: ChatStore | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  chatStore = await ChatStore.open(join(context.globalStorageUri.fsPath, "aura.sqlite"));
  context.subscriptions.push(vscode.commands.registerCommand("aura.providers.testConnection", async () => {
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
        };
        if (result === "valid") void vscode.window.showInformationMessage(messages[result]);
        else void vscode.window.showErrorMessage(messages[result]);
      },
    });
  }));
}

export async function deactivate(): Promise<void> {
  await chatStore?.close();
  chatStore = undefined;
}
