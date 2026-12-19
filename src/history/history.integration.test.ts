import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWithOptions } from "node:util";
import type { QuickInputButton, QuickPickItem } from "vscode";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatHistory } from "../chat/chatHistory";
import { sendConversation } from "../chat/conversation";
import { activate, deactivate } from "../extension";
import { dataset, type MaskingCase } from "../masking/synthetic-prompts.fixture";
import type { HistoryItem } from "./historyItem";
import { readerFor } from "./historyReader";
import { registerHistoryView, type HistoryViewHost } from "./historyView";

/**
 * HU11-T06: pruebas de integración de la historia HU11 con el dataset sintético de HU03-T05.
 * Cada prompt pasa por el envío real (enmascarado, SQLite y almacén seguro) hasta un proveedor
 * HTTPS simulado, y el historial se lee desde la vista real con sus comandos. La evidencia para
 * el KPI 4 de TG03 está en docs/sprints/HU11-T06-evidencia-historial.md.
 */

beforeAll(() => {
  process.env.TZ = "UTC";
});

type Summary = readonly (readonly [type: string, label: string, count: number])[];

// Resumen esperado de cada caso con secretos, con el tipo y la etiqueta de la alerta de HU10 (HU10-T05).
const expectedSummaries: Readonly<Record<string, Summary>> = {
  "despliegue con AWS y GitHub y saltos CRLF": [
    ["aws-access-key-id", "ID de clave de acceso de AWS", 1],
    ["github-token", "Token de GitHub", 1],
  ],
  "configuración JSON con un secreto y una referencia": [["generic-quoted-assignment", "Secreto asignado entre comillas", 1]],
  "URL con contraseña y datos de conexión": [["url-credentials", "Contraseña en una URL", 1]],
  "webhook con identificadores de equipo y canal": [["slack-webhook", "URL de webhook entrante de Slack", 1]],
  "JWT dentro de una cabecera de autorización": [["jwt", "JSON Web Token", 1]],
  "clave privada de varias líneas": [["private-key", "Clave privada (PEM u OpenSSH)", 1]],
  "patrones solapados en una contraseña entre comillas": [["generic-quoted-assignment", "Secreto asignado entre comillas", 1]],
  "secreto repetido junto a marcadores preexistentes": [["aws-access-key-id", "ID de clave de acceso de AWS", 2]],
};

function summaryOf({ id, secretValues }: MaskingCase): Summary {
  const summary = expectedSummaries[id] ?? [];
  if (secretValues.length > 0 && summary.length === 0) throw new Error(`Falta el resumen esperado del caso «${id}».`);
  return summary;
}

const providers = [
  { id: "openai", name: "OpenAI", models: ["gpt-4.1-mini", "gpt-4.1"], origin: "https://openai.invalid" },
  { id: "groq", name: "Groq", models: ["openai/gpt-oss-20b"], origin: "https://groq.invalid" },
] as const;
/**
 * Los casos pares van a OpenAI y los impares a Groq, para que los filtros tengan qué separar. Dentro de
 * OpenAI se alternan dos modelos, para que el filtro por modelo deje fuera peticiones del mismo proveedor.
 */
const providerOf = (index: number) => providers[index % 2]!;
const modelOf = (index: number): string => {
  const { models } = providerOf(index);
  return models[Math.floor(index / 2) % models.length]!;
};
const minute = 60_000;
const firstSentAt = Date.UTC(2026, 11, 10, 9, 0);
const sentAtOf = (index: number) => firstSentAt + index * minute;
const labelOf = (index: number) => `10/12/2026, 09:${String(index).padStart(2, "0")}`;
const tokensOf = (index: number) => ({ input: 10 + index, output: 5, total: 15 + index });

const logMethods = ["debug", "error", "info", "log", "warn"] as const;
const originalDispatcher = getGlobalDispatcher();
let directory: string;
let secretStorage: Map<string, string>;
let network: MockAgent;
let logs: ReturnType<typeof vi.spyOn>[];

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-hu11-t06-"));
  secretStorage = new Map();
  network = new MockAgent();
  network.disableNetConnect();
  setGlobalDispatcher(network);
  vi.useFakeTimers({ toFake: ["Date"] });
  logs = logMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
});

afterEach(async () => {
  try {
    await deactivate();
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setGlobalDispatcher(originalDispatcher);
    await network.close();
    await rm(directory, { recursive: true, force: true });
  }
});

/** Activa la extensión sobre un SQLite real en una carpeta temporal y un SecretStorage en memoria. */
function start(): Promise<ChatHistory> {
  return activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secretStorage.get(key),
      store: async (key, value) => { secretStorage.set(key, value); },
      delete: async (key) => { secretStorage.delete(key); },
    },
  });
}

/** Crea un chat con el prompt como título, lo envía a su proveedor simulado y devuelve el chat. */
async function send(history: ChatHistory, index: number, { input }: MaskingCase) {
  const target = providerOf(index);
  vi.setSystemTime(sentAtOf(index));
  const { input: prompt_tokens, output: completion_tokens, total: total_tokens } = tokensOf(index);
  network.get(target.origin).intercept({ path: "/chat", method: "POST" }).reply(200, {
    choices: [{ message: { content: "Respuesta simulada" } }],
    usage: { prompt_tokens, completion_tokens, total_tokens },
  });
  const chat = await history.createChat(input);
  const result = await sendConversation({
    history, chatId: chat.id, text: input,
    provider: { id: target.id, chatCompletionsUrl: `${target.origin}/chat` }, model: modelOf(index),
    readChatApiKeys: async () => new Map(providers.map(({ id }) => [id, `clave-ficticia-${id}`])),
  });
  expect(result.ok, `el envío del caso «${index}» falló`).toBe(true);
  return chat;
}

/** Envía todo el dataset y devuelve el índice del caso de cada chat. */
async function sendDataset(history: ChatHistory): Promise<Map<string, number>> {
  const caseOfChat = new Map<string, number>();
  for (const [index, testCase] of dataset.entries()) caseOfChat.set((await send(history, index, testCase)).id, index);
  network.assertNoPendingInterceptors();
  return caseOfChat;
}

/** Doble de QuickPick que elige, al mostrarse, la siguiente etiqueta del guion o, sin guion, se cierra como con Esc. */
class ScriptedQuickPick {
  title: string | undefined;
  buttons: readonly QuickInputButton[] = [];
  items: readonly QuickPickItem[] = [];
  selectedItems: readonly QuickPickItem[] = [];
  private accepted: (() => void)[] = [];
  private hidden: (() => void)[] = [];
  constructor(private readonly script: string[]) {}
  readonly onDidAccept = (listener: () => void) => this.subscribe(this.accepted, listener);
  readonly onDidHide = (listener: () => void) => this.subscribe(this.hidden, listener);
  readonly onDidTriggerButton = () => ({ dispose: () => undefined });
  show(): void {
    setTimeout(() => {
      const label = this.script.shift();
      if (label === undefined) {
        for (const listener of [...this.hidden]) listener();
        return;
      }
      const chosen = this.items.filter((item) => item.label === label);
      if (chosen.length !== 1) throw new Error(`No hay ningún elemento «${label}» en «${this.title}».`);
      this.selectedItems = chosen;
      for (const listener of [...this.accepted]) listener();
    });
  }
  hide(): void { for (const listener of [...this.hidden]) listener(); }
  dispose(): void { this.accepted = []; this.hidden = []; }
  private subscribe(list: (() => void)[], listener: () => void) {
    list.push(listener);
    return { dispose: () => { list.splice(list.indexOf(listener), 1); } };
  }
}

/**
 * Registra la vista real del historial con las mismas dependencias que la extensión (src/extension.ts),
 * sobre un doble de la API de VS Code que guarda todo lo que la vista enseña al usuario.
 */
function openView(history: ChatHistory) {
  let getChildren: (() => Promise<HistoryItem[]>) | undefined;
  const commands = new Map<string, (...args: unknown[]) => unknown>();
  const treeView: { message?: string; dispose(): void } = { dispose: () => undefined };
  const shown: string[] = [];
  let script: string[] = [];
  let confirm: string | undefined;
  const host: HistoryViewHost = {
    createTreeView: (_viewId, { treeDataProvider }) => {
      getChildren = () => (treeDataProvider as { getChildren(): Promise<HistoryItem[]> }).getChildren();
      return treeView;
    },
    registerCommand: (command, callback) => {
      commands.set(command, callback);
      return { dispose: () => undefined };
    },
    setContext: async () => undefined,
    withViewProgress: (task) => task(),
    toTreeItem: (item) => item,
    ui: {
      createQuickPick: () => new ScriptedQuickPick(script) as never,
      backButton: { iconPath: { id: "arrow-left" } as never, tooltip: "Atrás" },
      showWarningMessage: async (message, { detail }) => { shown.push(message, detail); return confirm; },
      showInformationMessage: async (message) => { shown.push(message); },
      showErrorMessage: async (message) => { shown.push(message); },
    },
  };
  registerHistoryView(host, {
    readHistory: readerFor({ list: (filter) => history.listRequests(filter) }),
    chats: history,
    catalog: { listCatalog: async () => providers.map(({ id, name }) => ({ id, name })) },
  });
  const run = (command: string, ...args: unknown[]) => Promise.resolve(commands.get(command)!(...args));
  return {
    shown,
    rows: () => getChildren!(),
    message: () => treeView.message,
    /** Abre Filtrar historial… y elige en orden las etiquetas dadas; al acabarlas, cierra la lista con Esc. */
    filter: (...labels: string[]) => { script = labels; return run("aura.history.filter"); },
    clearFilters: () => run("aura.history.clearFilters"),
    /** Pulsa Borrar datos sensibles guardados en la fila y responde al diálogo con `answer`. */
    clearSensitiveData: (row: HistoryItem, answer: string | undefined) => { confirm = answer; return run("aura.history.clearSensitiveData", row); },
  };
}

function includesValue(text: string, value: string): boolean {
  return text.includes(value) || text.includes(JSON.stringify(value).slice(1, -1));
}

function rowTexts(rows: readonly HistoryItem[]): string {
  return rows.map(({ label, description, tooltip, accessibilityLabel }) => [label, description, tooltip, accessibilityLabel].join("\n")).join("\n");
}

describe("HU11-T06 · historial de peticiones con el dataset sintético", () => {
  it("CA1: cada petición queda registrada con su fecha, su pareja, sus tokens y el resumen de lo detectado", async () => {
    const history = await start();
    const caseOfChat = await sendDataset(history);

    const entries = await history.listRequests();
    expect(entries).toHaveLength(dataset.length);
    for (const entry of entries) {
      const index = caseOfChat.get(entry.chatId)!;
      const { id: providerId } = providerOf(index);
      const model = modelOf(index);
      expect(entry, `caso «${dataset[index]!.id}»`).toStrictEqual({
        id: expect.any(String),
        chatId: entry.chatId,
        sentAt: sentAtOf(index),
        pair: { providerId, model },
        tokens: tokensOf(index),
        detections: summaryOf(dataset[index]!).map(([type, , count]) => ({ type, count })),
      });
    }
  });

  it("CA2: la vista muestra todas las peticiones de la más reciente a la más antigua, también al reabrir VS Code", async () => {
    const caseOfChat = await sendDataset(await start());
    await deactivate();
    const view = openView(await start());

    const rows = await view.rows();
    const order = rows.map(({ chatId }) => caseOfChat.get(chatId)!);
    expect(order).toEqual(dataset.map((_, index) => index).reverse());
    for (const row of rows) {
      const index = caseOfChat.get(row.chatId)!;
      const { name } = providerOf(index);
      const model = modelOf(index);
      const sensitive = summaryOf(dataset[index]!).reduce((sum, [, , count]) => sum + count, 0);
      expect(row.label).toBe(labelOf(index));
      expect(row.description).toBe([
        name, model, `${tokensOf(index).total} tokens`,
        sensitive === 0 ? "sin datos sensibles" : `${sensitive} ${sensitive === 1 ? "dato sensible" : "datos sensibles"}`,
      ].join(" · "));
      expect(row.icon).toBe(sensitive === 0 ? "circle-outline" : "shield");
      const tooltipSummary = sensitive === 0
        ? ["Sin datos sensibles"]
        : ["Datos sensibles:", ...summaryOf(dataset[index]!).map(([, label, count]) => `${label}: ${count}`)];
      expect(row.tooltip.split("\n").slice(-tooltipSummary.length)).toEqual(tooltipSummary);
    }
  });

  it("CA3: los filtros por proveedor, modelo y datos sensibles se combinan desde la vista y se pueden quitar", async () => {
    const history = await start();
    const caseOfChat = await sendDataset(history);
    const view = openView(history);
    const casesShown = async () => (await view.rows()).map(({ chatId }) => caseOfChat.get(chatId)!);
    const expected = (keep: (index: number) => boolean) => dataset.map((_, index) => index).filter(keep).reverse();
    const hasSecrets = (index: number) => dataset[index]!.secretValues.length > 0;

    await view.filter("Proveedor", "OpenAI");
    expect(await casesShown()).toEqual(expected((index) => providerOf(index).id === "openai"));
    expect(view.message()).toBe("Filtrado por: proveedor OpenAI");

    await view.filter("Modelo", "gpt-4.1-mini");
    expect(await casesShown()).toEqual(expected((index) => modelOf(index) === "gpt-4.1-mini"));
    // Las peticiones de OpenAI con gpt-4.1 desaparecen: el filtro por modelo separa dentro del mismo proveedor.
    expect((await view.rows()).some(({ description }) => description.includes(" · gpt-4.1 · "))).toBe(false);
    expect(view.message()).toBe("Filtrado por: proveedor OpenAI · modelo gpt-4.1-mini");

    await view.filter("Datos sensibles", "Con datos sensibles");
    expect(await casesShown()).toEqual(expected((index) => modelOf(index) === "gpt-4.1-mini" && hasSecrets(index)));
    expect(view.message()).toBe("Filtrado por: proveedor OpenAI · modelo gpt-4.1-mini · con datos sensibles");

    await view.filter("Proveedor", "Groq", "Datos sensibles", "Sin datos sensibles");
    expect(await casesShown()).toEqual(expected((index) => providerOf(index).id === "groq" && !hasSecrets(index)));
    expect(view.message()).toBe("Filtrado por: proveedor Groq · sin datos sensibles");

    await view.filter("Proveedor", "Todos");
    expect(await casesShown()).toEqual(expected((index) => !hasSecrets(index)));
    expect(view.message()).toBe("Filtrado por: sin datos sensibles");

    await view.clearFilters();
    expect(await casesShown()).toEqual(expected(() => true));
    expect(view.message()).toBeUndefined();
  });

  it("al eliminar un chat, sus peticiones desaparecen de la vista y las demás se conservan", async () => {
    const history = await start();
    const caseOfChat = await sendDataset(history);
    const view = openView(history);
    const [removed] = [...caseOfChat.keys()];

    await history.deleteChat(removed!);

    const rows = await view.rows();
    expect(rows).toHaveLength(dataset.length - 1);
    expect(rows.map(({ chatId }) => chatId)).not.toContain(removed);
    expect(await history.listRequests()).toHaveLength(dataset.length - 1);
  });
});

describe("HU11-T06 · KPI 4: el historial no contiene ningún valor original (RNF-01) y el mapeo se borra (RNF-13)", () => {
  it.each(dataset.map((testCase, index) => ({ ...testCase, index })))("$id", async (testCase) => {
    const { index, secretValues } = testCase;
    const history = await start();
    const chat = await send(history, index, testCase);
    network.assertNoPendingInterceptors();
    const view = openView(history);
    const { name } = providerOf(index);
    const hasSecrets = secretValues.length > 0;

    const entries = await history.listRequests();
    const unfiltered = await view.rows();
    await view.filter("Proveedor", name, "Datos sensibles", hasSecrets ? "Con datos sensibles" : "Sin datos sensibles");
    const filtered = await view.rows();
    const filterMessage = view.message() ?? "";
    expect(filtered).toHaveLength(1);

    // Borrar datos sensibles guardados: primero se cancela y después se confirma.
    const mappingKey = `aura.secretMap.${chat.id}`;
    expect(secretStorage.has(mappingKey)).toBe(true);
    await view.clearSensitiveData(filtered[0]!, undefined);
    expect(secretStorage.has(mappingKey)).toBe(true);
    await view.clearSensitiveData(filtered[0]!, "Borrar");
    expect(secretStorage.has(mappingKey)).toBe(false);
    expect(view.shown.at(-1)).toBe("Se han borrado los datos sensibles guardados de este chat.");
    const displayed = (await history.getMessagesForDisplay(chat.id)).map(({ content }) => content).join("\n");
    expect(await history.listRequests()).toStrictEqual(entries);

    const sqlite = await readFile(join(directory, "aura.sqlite"));
    const diagnostics = logs.flatMap(({ mock }) => mock.calls).map((args) =>
      formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null, showHidden: true }, ...args)).join("\n");
    const outputs: Record<string, string> = {
      "las entradas del historial": JSON.stringify(entries),
      "las filas de la vista": rowTexts(unfiltered),
      "las filas filtradas": rowTexts(filtered),
      "el texto de filtros activos": filterMessage,
      "los mensajes y diálogos": view.shown.join("\n"),
      "el chat tras borrar el mapeo": displayed,
      "la base de datos SQLite": `${sqlite.toString("latin1")}\n${sqlite.toString("utf8")}`,
      "los logs": diagnostics,
    };
    // Caso crítico del KPI 4: se comprueba cada valor etiquetado en cada salida.
    for (const [valueIndex, value] of secretValues.entries()) {
      for (const [where, text] of Object.entries(outputs)) {
        expect(includesValue(text, value), `Valor etiquetado ${valueIndex + 1} presente en ${where}`).toBe(false);
      }
    }
    expect(JSON.stringify(entries)).not.toContain("<SECRET_");
    expect(entries[0]?.detections).toStrictEqual(summaryOf(testCase).map(([type, , count]) => ({ type, count })));
    if (hasSecrets) expect(displayed).toMatch(/<SECRET_[0-9a-f-]{36}_\d+>/);
  });
});
