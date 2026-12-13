import type { QuickInputButton, QuickPickItem } from "vscode";
import type { RequestHistoryFilter } from "../persistence/requestHistory";
import type { QuickPickLike } from "../providers/ui/providerSteps";
import { runClearSensitiveData } from "./clearSensitiveDataFlow";
import { describeFilter, filterOptions, type FilterOptions } from "./historyFilter";
import { runHistoryFilter } from "./historyFilterFlow";
import { toHistoryItem, type HistoryItem } from "./historyItem";
import type { ReadHistory } from "./historyReader";

interface Disposable { dispose(): unknown }

/** Parte de la `TreeView` de VS Code que usa la vista: el mensaje de encima de las filas. */
interface HistoryTreeView extends Disposable { message?: string | undefined }

export interface HistoryViewHost {
  createTreeView(viewId: string, options: { treeDataProvider: unknown }): HistoryTreeView;
  registerCommand(command: string, callback: (...args: unknown[]) => unknown): Disposable;
  setContext(key: string, value: boolean): PromiseLike<unknown>;
  withViewProgress<T>(task: () => Promise<T>): PromiseLike<T>;
  toTreeItem(item: HistoryItem): unknown;
  ui: {
    createQuickPick<T extends QuickPickItem>(): QuickPickLike<T>;
    backButton: QuickInputButton;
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

/** Mismo texto que el estado de error de la vista (package.json, viewsWelcome). */
const loadErrorMessage = "No se pudo cargar el historial.";

const isActive = (filter: RequestHistoryFilter) => Object.keys(filter).length > 0;

/**
 * Lee el historial con los filtros activos y actualiza las claves de contexto de los estados vacío,
 * sin resultados y de error, y el texto de filtros activos.
 */
async function loadItems(host: HistoryViewHost, deps: HistoryViewDeps, treeView: HistoryTreeView, filter: RequestHistoryFilter): Promise<HistoryItem[]> {
  const filtered = isActive(filter);
  try {
    const [entries, catalog] = await host.withViewProgress(() =>
      Promise.all([filtered ? deps.readHistory(filter) : deps.readHistory(), deps.catalog.listCatalog()]));
    const providerNames = new Map(catalog.map(({ id, name }) => [id, name]));
    const chatTitles = new Map(deps.chats.listChats().map(({ id, title }) => [id, title]));
    // Al borrar un chat, sus entradas se borran en cascada (HU11-T01). Si se borra entre las dos lecturas, se omiten.
    const items = entries.flatMap((entry) => {
      const chatTitle = chatTitles.get(entry.chatId);
      if (chatTitle === undefined) return [];
      return [toHistoryItem(entry, { providerName: providerNames.get(entry.pair.providerId) ?? entry.pair.providerId, chatTitle })];
    });
    treeView.message = describeFilter(filter, catalog);
    await host.setContext("aura.history.loadError", false);
    await host.setContext("aura.history.empty", !filtered && items.length === 0);
    await host.setContext("aura.history.noMatches", filtered && items.length === 0);
    return items;
  } catch {
    // El error no se muestra ni se registra: podría contener datos sensibles (RNF-01).
    await host.setContext("aura.history.empty", false);
    await host.setContext("aura.history.noMatches", false);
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
  let filter: RequestHistoryFilter = {};
  const refresh = () => {
    for (const listener of [...listeners]) listener();
  };
  const applyFilter = (next: RequestHistoryFilter) => {
    filter = next;
    void host.setContext("aura.history.filtered", isActive(filter));
    refresh();
  };
  const treeDataProvider = {
    onDidChangeTreeData: (listener: () => void) => {
      listeners.push(listener);
      return { dispose: () => { listeners = listeners.filter((entry) => entry !== listener); } };
    },
    getChildren: (element?: HistoryItem) => (element ? [] : loadItems(host, deps, treeView, filter)),
    getTreeItem: (element: HistoryItem) => host.toTreeItem(element),
  };
  const treeView = host.createTreeView(historyViewId, { treeDataProvider });
  return [
    treeView,
    host.registerCommand("aura.history.refresh", refresh),
    host.registerCommand("aura.history.filter", async () => {
      let options: FilterOptions;
      try {
        // Las opciones salen de todo el historial, sin filtros: son los proveedores y modelos usados.
        const [entries, catalog] = await Promise.all([deps.readHistory(), deps.catalog.listCatalog()]);
        options = filterOptions(entries, catalog);
      } catch {
        // El error no se muestra ni se registra: podría contener datos sensibles (RNF-01).
        await host.ui.showErrorMessage(loadErrorMessage);
        return;
      }
      await runHistoryFilter({ ui: host.ui, options: async () => options, current: () => filter, apply: applyFilter });
    }),
    host.registerCommand("aura.history.clearFilters", () => applyFilter({})),
    host.registerCommand("aura.history.clearSensitiveData", async (row?: unknown) => {
      if (!isRowWithChat(row)) return;
      await runClearSensitiveData({ chats: deps.chats, ui: host.ui, withProgress: (task) => host.withViewProgress(task) }, row.chatId);
    }),
  ];
}
