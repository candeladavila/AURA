import type { HistoryItem } from "./historyItem";
import type { ReadHistory } from "./historyReader";

interface Disposable { dispose(): unknown }

export interface HistoryViewHost {
  createTreeView(viewId: string, options: { treeDataProvider: unknown }): Disposable;
  registerCommand(command: string, callback: (...args: unknown[]) => unknown): Disposable;
  setContext(key: string, value: boolean): PromiseLike<unknown>;
  withViewProgress<T>(task: () => Promise<T>): PromiseLike<T>;
  toTreeItem(item: HistoryItem): unknown;
  ui: {
    showWarningMessage(message: string, options: { modal: true; detail: string }, ...items: string[]): PromiseLike<string | undefined>;
    showInformationMessage(message: string): PromiseLike<unknown>;
    showErrorMessage(message: string): PromiseLike<unknown>;
  };
}

export interface HistoryViewDeps {
  readHistory: ReadHistory;
  chats: { listChats(): { id: string; title: string }[]; clearMapping(chatId: string): Promise<void> };
  catalog: { listCatalog(): Promise<{ id: string; name: string }[]> };
}

export function registerHistoryView(_host: HistoryViewHost, _deps: HistoryViewDeps): Disposable[] {
  return [];
}
