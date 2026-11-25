import { join } from "node:path";
import type * as vscode from "vscode";
import { ChatStore } from "./persistence/chatStore";

let chatStore: ChatStore | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  chatStore = await ChatStore.open(join(context.globalStorageUri.fsPath, "aura.sqlite"));
}

export async function deactivate(): Promise<void> {
  await chatStore?.close();
  chatStore = undefined;
}
