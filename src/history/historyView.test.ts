import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatHistory } from "../chat/chatHistory";
import { sendConversation } from "../chat/conversation";
import { SecretMapStore } from "../masking/secretMapStore";
import { ChatStore } from "../persistence/chatStore";
import type { RequestHistoryEntry } from "../persistence/requestHistory";
import type { HistoryFilterFlowDeps } from "./historyFilterFlow";
import type { HistoryItem } from "./historyItem";
import { readerFor } from "./historyReader";
import { registerHistoryView, type HistoryViewDeps, type HistoryViewHost } from "./historyView";

beforeAll(() => {
  process.env.TZ = "UTC";
});

// La lista de filtros se prueba aparte (historyFilterFlow.test.ts): aquí solo interesa lo que aplica.
const filterFlow = vi.hoisted(() => ({ calls: [] as HistoryFilterFlowDeps[] }));
vi.mock("./historyFilterFlow", () => ({
  runHistoryFilter: vi.fn(async (deps: HistoryFilterFlowDeps) => { filterFlow.calls.push(deps); }),
}));
beforeEach(() => { filterFlow.calls.length = 0; });

// Token inventado con el formato de GitHub: no pertenece a ninguna cuenta real.
const INVENTED_TOKEN = "ghp_A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8";

function entry(id: string, chatId: string, sentAt: number, detections: RequestHistoryEntry["detections"] = []): RequestHistoryEntry {
  return {
    id, chatId, sentAt,
    pair: { providerId: "openai", model: "gpt-4.1-mini" },
    tokens: { input: 20, output: 5, total: 25 },
    detections,
  };
}

const newest = entry("envio-3", "chat-1", 3000, [{ type: "github-token", count: 1 }]);
const middle = entry("envio-2", "chat-2", 2000);
const oldest = entry("envio-1", "chat-1", 1000);

interface TreeDataProvider {
  onDidChangeTreeData(listener: () => void): { dispose(): unknown };
  getChildren(element?: HistoryItem): Promise<HistoryItem[]> | HistoryItem[];
  getTreeItem(element: HistoryItem): unknown;
}

function setup(deps: Partial<HistoryViewDeps> = {}) {
  let treeDataProvider: TreeDataProvider | undefined;
  const commands = new Map<string, (...args: unknown[]) => unknown>();
  const context = new Map<string, boolean>();
  const treeView: { message?: string; dispose(): void } = { dispose: () => undefined };
  const host: HistoryViewHost = {
    createTreeView: vi.fn((_viewId: string, options: { treeDataProvider: unknown }) => {
      treeDataProvider = options.treeDataProvider as TreeDataProvider;
      return treeView;
    }),
    registerCommand: (command, callback) => {
      commands.set(command, callback);
      return { dispose: () => undefined };
    },
    setContext: async (key, value) => { context.set(key, value); },
    withViewProgress: vi.fn((task) => task()),
    toTreeItem: (item) => item,
    ui: {
      createQuickPick: vi.fn() as never,
      backButton: { iconPath: { id: "arrow-left" } as never, tooltip: "Atrás" },
      showWarningMessage: vi.fn(async () => undefined),
      showInformationMessage: vi.fn(async () => undefined),
      showErrorMessage: vi.fn(async () => undefined),
    },
  };
  const fullDeps: HistoryViewDeps = {
    readHistory: async () => [newest, middle, oldest],
    chats: {
      listChats: () => [
        { id: "chat-1", title: "Revisar el despliegue" },
        { id: "chat-2", title: "Nuevo chat" },
      ],
      clearMapping: vi.fn(async () => undefined),
    },
    catalog: { listCatalog: async () => [{ id: "openai", name: "OpenAI" }] },
    ...deps,
  };
  const disposables = registerHistoryView(host, fullDeps);
  const items = async () => {
    expect(treeDataProvider, "la vista no se ha registrado").toBeDefined();
    return treeDataProvider!.getChildren();
  };
  return { host, deps: fullDeps, commands, context, disposables, items, tree: () => treeDataProvider!, treeView };
}

describe("vista del historial (HU11-T03)", () => {
  it("muestra una etiqueta genérica para un tipo de detección desconocido", async () => {
    const unexpected = { type: INVENTED_TOKEN, count: 1 } as unknown as RequestHistoryEntry["detections"][number];
    const { items } = setup({ readHistory: async () => [{ ...newest, detections: [unexpected] }] });
    const rows = await items();
    expect(rows[0]?.tooltip).toContain("Tipo no reconocido: 1");
    expect(JSON.stringify(rows)).not.toContain(INVENTED_TOKEN);
  });

  it("omite recuentos inválidos sin mostrar sus valores en la fila", async () => {
    const invalid = { type: "github-token", count: INVENTED_TOKEN } as unknown as RequestHistoryEntry["detections"][number];
    const { items } = setup({ readHistory: async () => [{ ...newest, detections: [invalid, ...newest.detections] }] });
    const rows = await items();
    expect(rows[0]?.description).toContain("1 dato sensible");
    expect(JSON.stringify(rows)).not.toContain(INVENTED_TOKEN);
  });

  it("registra la vista aura.history con su comando Actualizar", () => {
    const { host, commands } = setup();

    expect(host.createTreeView).toHaveBeenCalledWith("aura.history", expect.anything());
    expect(commands.has("aura.history.refresh")).toBe(true);
  });

  it("muestra las peticiones de la más reciente a la más antigua, con el proveedor y el título del chat", async () => {
    const { items, host } = setup();

    const rows = await items();

    expect(rows.map((row) => row.id)).toEqual(["envio-3", "envio-2", "envio-1"]);
    expect(rows[0]!.description).toBe("OpenAI · gpt-4.1-mini · 25 tokens · 1 dato sensible");
    expect(rows[0]!.tooltip.split("\n")[0]).toBe("Chat: Revisar el despliegue");
    expect(rows[1]!.tooltip.split("\n")[0]).toBe("Chat: Nuevo chat");
    expect(host.withViewProgress).toHaveBeenCalled();
  });

  it("muestra el orden que devuelve el almacén, sin reordenar", async () => {
    const { items } = setup({ readHistory: async () => [oldest, newest] });

    expect((await items()).map((row) => row.id)).toEqual(["envio-1", "envio-3"]);
  });

  it("sin peticiones, activa el estado vacío", async () => {
    const { items, context } = setup({ readHistory: async () => [] });

    await expect(items()).resolves.toEqual([]);
    expect(context.get("aura.history.empty")).toBe(true);
    expect(context.get("aura.history.loadError")).toBe(false);
  });

  it("con peticiones, desactiva los estados vacío y de error", async () => {
    const { items, context } = setup();

    await items();
    expect(context.get("aura.history.empty")).toBe(false);
    expect(context.get("aura.history.loadError")).toBe(false);
  });

  it("si la lectura falla, activa el estado de error sin mostrar ni registrar el error", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    const { items, context, host } = setup({ readHistory: async () => { throw new Error(`fallo con ${INVENTED_TOKEN}`); } });

    await expect(items()).resolves.toEqual([]);
    expect(context.get("aura.history.loadError")).toBe(true);
    expect(context.get("aura.history.empty")).toBe(false);
    expect(host.ui.showErrorMessage).not.toHaveBeenCalled();
    for (const spy of logs) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it("si el proveedor ya no está en el catálogo, muestra su identificador", async () => {
    const { items } = setup({ catalog: { listCatalog: async () => [] } });

    expect((await items())[0]!.description).toBe("openai · gpt-4.1-mini · 25 tokens · 1 dato sensible");
  });

  it("omite una petición cuyo chat se borró entre la lectura del historial y la de los chats y, si las omite todas, activa el estado vacío", async () => {
    const someDeleted = setup({
      chats: { listChats: () => [{ id: "chat-1", title: "Revisar el despliegue" }], clearMapping: vi.fn() },
    });

    expect((await someDeleted.items()).map((row) => row.id)).toEqual(["envio-3", "envio-1"]);
    expect(someDeleted.context.get("aura.history.empty")).toBe(false);

    const allDeleted = setup({
      readHistory: async () => [middle],
      chats: { listChats: () => [{ id: "chat-1", title: "Revisar el despliegue" }], clearMapping: vi.fn() },
    });

    await expect(allDeleted.items()).resolves.toEqual([]);
    expect(allDeleted.context.get("aura.history.empty")).toBe(true);
    expect(allDeleted.context.get("aura.history.loadError")).toBe(false);
  });

  it("Actualizar vuelve a leer el historial", async () => {
    const readHistory = vi.fn(async () => [newest]);
    const { commands, tree } = setup({ readHistory });
    const changed = vi.fn();
    tree().onDidChangeTreeData(changed);

    await commands.get("aura.history.refresh")!();

    expect(changed).toHaveBeenCalledOnce();
  });
});

/** Ejecuta un comando de la vista, comprobando antes que está registrado. */
function run(commands: Map<string, (...args: unknown[]) => unknown>, command: string): unknown {
  expect(commands.has(command), `falta el comando ${command}`).toBe(true);
  return commands.get(command)!();
}

describe("filtros de la vista del historial (HU11-T04)", () => {
  /** Abre la lista de filtros y aplica el filtro como si el usuario lo eligiera. */
  async function applyFilter(commands: Map<string, (...args: unknown[]) => unknown>, filter: Parameters<HistoryFilterFlowDeps["apply"]>[0]) {
    await run(commands, "aura.history.filter");
    filterFlow.calls.at(-1)!.apply(filter);
  }

  it("las opciones de la lista de filtros salen de todo el historial, con el nombre del catálogo", async () => {
    const readHistory = vi.fn(async () => [newest, middle, oldest]);
    const { commands } = setup({ readHistory });

    await run(commands, "aura.history.filter");
    const options = await filterFlow.calls[0]!.options();

    expect(readHistory).toHaveBeenLastCalledWith();
    expect(options.providers).toEqual([{ id: "openai", name: "OpenAI" }]);
    expect(filterFlow.calls[0]!.current()).toEqual({});
  });

  it("si no se puede leer el historial al abrir la lista de filtros, lo indica sin el texto del error y no la abre", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    const { commands, host } = setup({ readHistory: async () => { throw new Error(`fallo con ${INVENTED_TOKEN}`); } });

    await expect(run(commands, "aura.history.filter")).resolves.toBeUndefined();

    expect(filterFlow.calls).toHaveLength(0);
    expect(host.ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("No se pudo cargar el historial.");
    for (const spy of logs) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it("al aplicar un filtro, vuelve a leer el historial con él y muestra los filtros activos", async () => {
    const readHistory = vi.fn(async () => [newest]);
    const { commands, items, tree, context, treeView } = setup({ readHistory });
    const changed = vi.fn();
    tree().onDidChangeTreeData(changed);

    await applyFilter(commands, { providerId: "openai", hasDetections: true });
    const rows = await items();

    expect(changed).toHaveBeenCalledOnce();
    expect(readHistory).toHaveBeenLastCalledWith({ providerId: "openai", hasDetections: true });
    expect(rows.map((row) => row.id)).toEqual(["envio-3"]);
    expect(treeView.message).toBe("Filtrado por: proveedor OpenAI · con datos sensibles");
    expect(filterFlow.calls[0]!.current()).toEqual({ providerId: "openai", hasDetections: true });
    expect(context.get("aura.history.filtered")).toBe(true);
    expect(context.get("aura.history.noMatches")).toBe(false);
    expect(context.get("aura.history.empty")).toBe(false);
  });

  it("si ninguna petición cumple los filtros, activa el estado sin resultados y no el vacío", async () => {
    const { commands, items, context } = setup({ readHistory: async () => [] });

    await applyFilter(commands, { model: "gpt-4.1" });

    await expect(items()).resolves.toEqual([]);
    expect(context.get("aura.history.noMatches")).toBe(true);
    expect(context.get("aura.history.empty")).toBe(false);
  });

  it("Quitar filtros vuelve a leer todo el historial y quita el texto de filtros activos", async () => {
    const readHistory = vi.fn(async () => [newest, middle, oldest]);
    const { commands, items, context, treeView } = setup({ readHistory });
    await applyFilter(commands, { hasDetections: false });
    await items();

    await run(commands, "aura.history.clearFilters");
    const rows = await items();

    expect(readHistory).toHaveBeenLastCalledWith();
    expect(rows).toHaveLength(3);
    expect(treeView.message).toBeUndefined();
    expect(context.get("aura.history.filtered")).toBe(false);
    expect(context.get("aura.history.noMatches")).toBe(false);
  });
});

describe("el título del chat se muestra enmascarado (HU11-T03, RNF-01)", () => {
  let directory: string | undefined;

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
    directory = undefined;
  });

  it("un secreto del primer mensaje del chat no aparece en ninguna parte de la fila", async () => {
    directory = await mkdtemp(join(tmpdir(), "aura-historial-"));
    const store = await ChatStore.open(join(directory, "aura.sqlite"));
    const history = new ChatHistory(store, {} as SecretMapStore);
    const chat = await history.createChat(`Configura el CI con ${INVENTED_TOKEN}`);

    const { items } = setup({
      readHistory: async () => [{ ...newest, chatId: chat.id }],
      chats: { listChats: () => history.listChats(), clearMapping: vi.fn() },
    });
    const [row] = await items();
    await history.close();

    expect(row!.tooltip.split("\n")[0]).toMatch(/^Chat: Configura el CI con \S+$/);
    for (const text of [row!.label, row!.description, row!.tooltip, row!.accessibilityLabel]) {
      expect(text).not.toContain(INVENTED_TOKEN);
      expect(text).not.toContain(INVENTED_TOKEN.slice(4));
    }
  });
  it("con filtros activos, el secreto tampoco aparece en la fila ni en el texto de filtros activos (HU11-T04)", async () => {
    directory = await mkdtemp(join(tmpdir(), "aura-historial-"));
    const store = await ChatStore.open(join(directory, "aura.sqlite"));
    const history = new ChatHistory(store, {} as SecretMapStore);
    const chat = await history.createChat(`Configura el CI con ${INVENTED_TOKEN}`);

    const { items, commands, treeView } = setup({
      readHistory: async () => [{ ...newest, chatId: chat.id }],
      chats: { listChats: () => history.listChats(), clearMapping: vi.fn() },
    });
    await run(commands, "aura.history.filter");
    filterFlow.calls[0]!.apply({ providerId: "openai", model: "gpt-4.1-mini", hasDetections: true });
    const [row] = await items();
    await history.close();

    for (const text of [row!.label, row!.description, row!.tooltip, row!.accessibilityLabel, treeView.message!]) {
      expect(text).not.toContain(INVENTED_TOKEN);
      expect(text).not.toContain(INVENTED_TOKEN.slice(4));
    }
  });

  it("HU11-T05: conserva solo el resumen al enviar, guardar en SQLite y mostrar el historial", async () => {
    directory = await mkdtemp(join(tmpdir(), "aura-historial-"));
    const path = join(directory, "aura.sqlite");
    const secretStorage = new Map<string, string>();
    const history = new ChatHistory(await ChatStore.open(path), new SecretMapStore({
      get: async (key) => secretStorage.get(key),
      store: async (key, value) => { secretStorage.set(key, value); },
      delete: async (key) => { secretStorage.delete(key); },
    }));
    const logs = (["log", "info", "warn", "error", "debug"] as const)
      .map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
    const provider = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({
      choices: [{ message: { content: "Respuesta de prueba" } }],
    }));
    try {
      const chat = await history.createChat(`Configura el CI con ${INVENTED_TOKEN}`);
      const result = await sendConversation({
        history, chatId: chat.id, text: `Primero ${INVENTED_TOKEN}\nDespués ${INVENTED_TOKEN}`,
        provider: { id: "openai", chatCompletionsUrl: "https://proveedor.invalid/chat" },
        model: "gpt-4.1-mini",
        readChatApiKeys: async () => new Map([["openai", "clave-ficticia"]]),
      });
      expect(result.ok).toBe(true);
      expect(provider).toHaveBeenCalledOnce();
      expect(String(provider.mock.calls[0]?.[1]?.body)).not.toContain(INVENTED_TOKEN);

      const readHistory = readerFor({ list: () => history.listRequests() });
      const entries = await readHistory();
      expect(entries).toHaveLength(1);
      expect(entries[0]?.detections).toStrictEqual([{ type: "github-token", count: 2 }]);
      expect(JSON.stringify(entries)).not.toContain("<SECRET_");

      const { items } = setup({ readHistory, chats: history });
      const rows = await items();
      expect(rows).toHaveLength(1);
      expect(rows[0]?.description).toContain("2 datos sensibles");
      expect(rows[0]?.tooltip).toContain("Token de GitHub: 2");
      for (const output of [JSON.stringify(entries), JSON.stringify(rows), JSON.stringify(logs.flatMap((log) => log.mock.calls))]) {
        expect(output).not.toContain(INVENTED_TOKEN);
      }
      expect((await readFile(path)).includes(INVENTED_TOKEN)).toBe(false);
    } finally {
      provider.mockRestore();
      for (const log of logs) log.mockRestore();
      await history.close();
    }
  });
});

describe("acción de borrar los datos sensibles guardados desde la vista (HU11-T03)", () => {
  it("borra el mapeo del chat de la fila elegida tras confirmarlo", async () => {
    const { items, commands, host, deps } = setup();
    vi.mocked(host.ui.showWarningMessage).mockResolvedValueOnce("Borrar");
    const [row] = await items();

    await commands.get("aura.history.clearSensitiveData")!(row);

    expect(deps.chats.clearMapping).toHaveBeenCalledExactlyOnceWith("chat-1");
    expect(host.ui.showInformationMessage).toHaveBeenCalledWith("Se han borrado los datos sensibles guardados de este chat.");
  });

  it("sin una fila, no hace nada", async () => {
    const { commands, host, deps } = setup();

    await commands.get("aura.history.clearSensitiveData")!();

    expect(host.ui.showWarningMessage).not.toHaveBeenCalled();
    expect(deps.chats.clearMapping).not.toHaveBeenCalled();
  });
});
