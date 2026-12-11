import type { HistoryViewDeps, HistoryViewHost } from "./historyView";

export interface ClearSensitiveDataDeps {
  chats: HistoryViewDeps["chats"];
  ui: HistoryViewHost["ui"];
  withProgress<T>(task: () => Promise<T>): PromiseLike<T>;
}

export async function runClearSensitiveData(_deps: ClearSensitiveDataDeps, _chatId: string): Promise<void> {}
