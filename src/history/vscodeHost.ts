import type * as vscode from "vscode";
import type { HistoryItem } from "./historyItem";
import type { HistoryViewHost } from "./historyView";

export function createHistoryViewHost(_api: typeof vscode): HistoryViewHost & { toTreeItem(item: HistoryItem): vscode.TreeItem } {
  throw new Error("Sin implementar");
}
