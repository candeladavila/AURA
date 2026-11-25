import { join } from "node:path";
import type * as vscode from "vscode";
import { ChatHistory } from "./chat/chatHistory";
import { SecretMapStore } from "./masking/secretMapStore";
import { ChatStore } from "./persistence/chatStore";

const cleanupIntervalMs = 60 * 60 * 1000;
let chatHistory: ChatHistory | undefined;
let cleanupTimer: NodeJS.Timeout | undefined;

type ActivationContext = {
  globalStorageUri: Pick<vscode.Uri, "fsPath">;
  secrets: Pick<vscode.SecretStorage, "get" | "store" | "delete">;
};

export async function activate(context: ActivationContext): Promise<ChatHistory> {
  const chatStore = await ChatStore.open(join(context.globalStorageUri.fsPath, "aura.sqlite"));
  const history = new ChatHistory(chatStore, new SecretMapStore(context.secrets));
  await history.clearExpiredMappings();
  chatHistory = history;
  cleanupTimer = setInterval(() => {
    void history.clearExpiredMappings().catch(() => undefined);
  }, cleanupIntervalMs).unref();
  return history;
}

export async function deactivate(): Promise<void> {
  clearInterval(cleanupTimer);
  cleanupTimer = undefined;
  const history = chatHistory;
  chatHistory = undefined;
  await history?.close();
}
