import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWithOptions } from "node:util";
import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import type { Memento } from "vscode";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { dataset } from "../masking/synthetic-prompts.fixture";
import { ChatSelections } from "./chatSelections";
import { openConversation } from "./conversationView";

type ExpectedDetection = readonly [type: string, typeLabel: string, line: number, column: number];

// Tipo y ubicación esperados de cada caso del dataset de HU03-T05, deducidos del catálogo de patrones.
const expectedDetections: Readonly<Record<string, readonly ExpectedDetection[]>> = {
  "despliegue con AWS y GitHub y saltos CRLF": [
    ["aws-access-key-id", "ID de clave de acceso de AWS", 2, 26],
    ["github-token", "Token de GitHub", 3, 16],
  ],
  "configuración JSON con un secreto y una referencia": [
    ["generic-quoted-assignment", "Secreto asignado entre comillas", 2, 14],
  ],
  "URL con contraseña y datos de conexión": [["url-credentials", "Contraseña en una URL", 1, 33]],
  "webhook con identificadores de equipo y canal": [["slack-webhook", "URL de webhook entrante de Slack", 1, 92]],
  "JWT dentro de una cabecera de autorización": [["jwt", "JSON Web Token", 2, 23]],
  "clave privada de varias líneas": [["private-key", "Clave privada (PEM u OpenSSH)", 2, 1]],
  "patrones solapados en una contraseña entre comillas": [
    ["generic-quoted-assignment", "Secreto asignado entre comillas", 1, 19],
  ],
  "secreto repetido junto a marcadores preexistentes": [
    ["aws-access-key-id", "ID de clave de acceso de AWS", 1, 30],
    ["aws-access-key-id", "ID de clave de acceso de AWS", 1, 80],
  ],
};

const origin = "https://proveedor.invalid";
const pair = { providerId: "simulado", model: "modelo-simulado" };
const logMethods = ["debug", "error", "info", "log", "warn"] as const;
const originalDispatcher = getGlobalDispatcher();
let directory: string;
let provider: MockAgent;
let window: Window | undefined;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-hu10-t05-"));
  provider = new MockAgent();
  provider.disableNetConnect();
  setGlobalDispatcher(provider);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await window?.happyDOM.close();
  window = undefined;
  await deactivate();
  setGlobalDispatcher(originalDispatcher);
  await provider.close();
  await rm(directory, { recursive: true, force: true });
});

function memoryState(): Pick<Memento, "get" | "update"> {
  const values = new Map<string, unknown>();
  return {
    get<T>(key: string, fallback?: T): T | undefined {
      return (values.get(key) as T | undefined) ?? fallback;
    },
    update: async (key: string, value: unknown) => { values.set(key, structuredClone(value)); },
  } as Pick<Memento, "get" | "update">;
}

/** Abre la conversación real y la conecta con su página en happy-dom, como haría la webview de VS Code. */
async function openChat() {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  const { Window } = await import("happy-dom");
  const page = new Window();
  window = page;
  const posted: unknown[] = [];
  const pending: Promise<unknown>[] = [];
  let listener: ((message: unknown) => unknown) | undefined;
  const webview = {
    html: "",
    postMessage: async (message: unknown) => {
      posted.push(message);
      page.dispatchEvent(new page.MessageEvent("message", { data: message }));
      return true;
    },
    onDidReceiveMessage: (callback: (message: unknown) => unknown) => { listener = callback; return { dispose() {} }; },
  };
  await openConversation({
    history, webview,
    providers: {
      listProviders: async () => [{ id: pair.providerId, name: "Simulado", models: [pair.model], status: "valid", maskedApiKey: "••••••••a1b2" }],
      listCatalog: async () => [{ id: pair.providerId, name: "Simulado", models: [pair.model] }],
      readChatApiKeys: async () => new Map([[pair.providerId, "clave-ficticia-de-prueba"]]),
    },
    chatEndpoints: { [pair.providerId]: `${origin}/chat` },
    selections: new ChatSelections(memoryState()),
    openProviders: () => undefined,
  });

  const parsed = new page.DOMParser().parseFromString(webview.html, "text/html");
  const script = parsed.querySelector("script")?.textContent ?? "";
  parsed.querySelectorAll("script").forEach((element) => element.remove());
  page.document.head.innerHTML = parsed.head.innerHTML;
  page.document.body.innerHTML = parsed.body.innerHTML;
  const vscode = { postMessage: (message: unknown) => { pending.push(Promise.resolve(listener?.(message))); } };
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => vscode);
  const settle = async () => { while (pending.length > 0) await pending.shift(); };
  await settle();

  return {
    document: page.document,
    posted,
    /** Escribe el prompt, lo envía desde la página y espera a que la extensión termine. */
    async send(text: string) {
      (page.document.getElementById("prompt") as unknown as { value: string }).value = text;
      page.document.getElementById("form")?.dispatchEvent(new page.Event("submit", { cancelable: true }));
      await settle();
    },
  };
}

function includesValue(text: string, value: string): boolean {
  return text.includes(value) || text.includes(JSON.stringify(value).slice(1, -1));
}

it.each(dataset)("HU10-T05 · informe y alerta sin el valor original: $id", async ({ id, input, secretValues }) => {
  const expected = expectedDetections[id] ?? [];
  if (secretValues.length > 0 && expected.length === 0) throw new Error(`Falta la expectativa del caso «${id}».`);
  const logs = logMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  let outgoingBody = "";
  provider.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => { outgoingBody = body; return true; },
  }).reply(200, { choices: [{ message: { content: "Respuesta simulada" } }] });

  const chat = await openChat();
  await chat.send(input);
  provider.assertNoPendingInterceptors();

  const reply = chat.posted.find((message) => (message as { type?: unknown }).type === "reply") as
    | { text: string; report?: { detections: { type: string; typeLabel: string; location: { line: number; column: number }; marker: string }[] } }
    | undefined;
  if (!reply) throw new Error("La conversación no devolvió la respuesta.");
  const alert = chat.document.querySelector("#messages details.alert");

  // Caso crítico del KPI 4: se comprueba antes que la estructura para que una fuga se notifique como tal.
  const diagnostics = logs.flatMap(({ mock }) => mock.calls).map((args) =>
    formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null, showHidden: true }, ...args),
  ).join("\n");
  for (const [index, value] of secretValues.entries()) {
    const label = `Valor etiquetado ${index + 1}`;
    expect(includesValue(JSON.stringify(reply.report ?? {}), value), `${label} presente en el informe`).toBe(false);
    expect(includesValue(alert?.outerHTML ?? "", value), `${label} presente en la alerta`).toBe(false);
    expect(includesValue(diagnostics, value), `${label} presente en los logs`).toBe(false);
    expect(includesValue(outgoingBody, value), `${label} presente en la petición`).toBe(false);
  }

  if (expected.length === 0) {
    expect(reply.report).toBeUndefined();
    expect(alert).toBeNull();
  } else {
    const sent = JSON.parse(outgoingBody) as { messages: { content: string }[] };
    const markers = [...new Set(sent.messages[0]?.content.match(/<SECRET_[0-9a-f-]{36}_\d+>/g) ?? [])];
    expect(reply.report?.detections).toEqual(expected.map(([type, typeLabel, line, column], index) =>
      ({ type, typeLabel, location: { line, column }, marker: markers[index] })));
    const rows = [...alert?.querySelectorAll("tbody tr") ?? []].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent));
    expect(rows).toEqual(expected.map(([, typeLabel, line, column], index) =>
      [typeLabel, `Línea ${line}, columna ${column}`, `[SECRET_${index + 1}]`]));
  }
});
