import { join } from "node:path";
import type * as vscode from "vscode";
import { ChatHistory } from "./chat/chatHistory";
import { SecretMapStore } from "./masking/secretMapStore";
import { ChatStore } from "./persistence/chatStore";

let chatStore: ChatStore | undefined;

type ActivationContext = {
  globalStorageUri: Pick<vscode.Uri, "fsPath">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">;
};

export async function activate(context: ActivationContext): Promise<ChatHistory> {
  chatStore = await ChatStore.open(join(context.globalStorageUri.fsPath, "aura.sqlite"));
  return new ChatHistory(chatStore, new SecretMapStore(context.secrets));
}

export async function deactivate(): Promise<void> {
  await chatStore?.close();
  chatStore = undefined;
}
