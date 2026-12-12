import { runClearSensitiveData } from "./clearSensitiveDataFlow";
import { toHistoryItem, type HistoryItem } from "./historyItem";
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

export const historyViewId = "aura.history";

/** Lee el historial y actualiza las claves de contexto de los estados vacío y de error. */
async function loadItems(host: HistoryViewHost, deps: HistoryViewDeps): Promise<HistoryItem[]> {
  try {
    const [entries, catalog] = await host.withViewProgress(() => Promise.all([deps.readHistory(), deps.catalog.listCatalog()]));
    const providerNames = new Map(catalog.map(({ id, name }) => [id, name]));
    const chatTitles = new Map(deps.chats.listChats().map(({ id, title }) => [id, title]));
    // Al borrar un chat, sus entradas se borran en cascada (HU11-T01). Si se borra entre las dos lecturas, se omiten.
    const items = entries.flatMap((entry) => {
      const chatTitle = chatTitles.get(entry.chatId);
      if (chatTitle === undefined) return [];
      return [toHistoryItem(entry, { providerName: providerNames.get(entry.pair.providerId) ?? entry.pair.providerId, chatTitle })];
    });
    await host.setContext("aura.history.loadError", false);
    await host.setContext("aura.history.empty", items.length === 0);
    return items;
  } catch {
    // El error no se muestra ni se registra: podría contener datos sensibles (RNF-01).
    await host.setContext("aura.history.empty", false);
    await host.setContext("aura.history.loadError", true);
    return [];
  }
}

function isRowWithChat(value: unknown): value is HistoryItem {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Partial<HistoryItem>;
  return typeof row.chatId === "string" && row.contextValue === "historyEntry";
}

/** Registra la vista del historial (docs/ui/hu11-historial.md) y sus comandos. Devuelve lo que hay que liberar. */
export function registerHistoryView(host: HistoryViewHost, deps: HistoryViewDeps): Disposable[] {
  let listeners: Array<() => void> = [];
  const refresh = () => {
    for (const listener of [...listeners]) listener();
  };
  const treeDataProvider = {
    onDidChangeTreeData: (listener: () => void) => {
      listeners.push(listener);
      return { dispose: () => { listeners = listeners.filter((entry) => entry !== listener); } };
    },
    getChildren: (element?: HistoryItem) => (element ? [] : loadItems(host, deps)),
    getTreeItem: (element: HistoryItem) => host.toTreeItem(element),
  };
  return [
    host.createTreeView(historyViewId, { treeDataProvider }),
    host.registerCommand("aura.history.refresh", refresh),
    host.registerCommand("aura.history.clearSensitiveData", async (row?: unknown) => {
      if (!isRowWithChat(row)) return;
      await runClearSensitiveData({ chats: deps.chats, ui: host.ui, withProgress: (task) => host.withViewProgress(task) }, row.chatId);
    }),
  ];
}
