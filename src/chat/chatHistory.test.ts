import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { activate, deactivate } from "../extension";
import { sendPrompt } from "./sendPrompt";

const origin = "https://proveedor.invalid";
const endpoint = "/v1/chat/completions";
const fakeSecret = "AKIA" + "EXAMPLE000000000";
const originalDispatcher = getGlobalDispatcher();

let directory: string;
let context: ExtensionContext;
let storedSecrets: Map<string, string>;
let provider: MockAgent;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-chat-history-"));
  storedSecrets = new Map();
  context = {
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key: string) => storedSecrets.get(key),
      store: async (key: string, value: string) => { storedSecrets.set(key, value); },
      delete: async (key: string) => { storedSecrets.delete(key); },
    },
  } as ExtensionContext;
  provider = new MockAgent();
  provider.disableNetConnect();
  setGlobalDispatcher(provider);
});

afterEach(async () => {
  try {
    await deactivate();
  } finally {
    vi.restoreAllMocks();
    setGlobalDispatcher(originalDispatcher);
    await provider.close();
    await rm(directory, { recursive: true, force: true });
  }
});

it("envía el marcador y recupera el prompt original al reabrir el chat", async () => {
  const logs = (["log", "info", "warn", "error", "debug"] as const)
    .map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  const history = await activate(context);
  expect(history).toBeDefined();
  const chat = await history.createChat("Despliegue");
  const original = `¿Qué hace AWS=${fakeSecret}?`;
  const prompt = await history.savePrompt(chat.id, original);

  expect(prompt.content).toMatch(/^¿Qué hace AWS=<SECRET_[^>]+>\?$/);
  provider.get(origin).intercept({
    path: endpoint,
    method: "POST",
    body: JSON.stringify({ model: "simulado", messages: [{ role: "user", content: prompt.content }] }),
  }).reply(200, { choices: [{ message: { content: "Respuesta simulada" } }] });
  await expect(sendPrompt({
    provider: { id: "simulado", chatCompletionsUrl: origin + endpoint },
    model: "simulado",
    prompt: prompt.content,
  }, { getApiKey: async () => "clave-inventada-del-proveedor" })).resolves.toBe("Respuesta simulada");
  provider.assertNoPendingInterceptors();

  await deactivate();
  const db = await readFile(join(directory, "aura.sqlite"));
  expect(db.includes(fakeSecret)).toBe(false);
  expect(db.includes(prompt.content)).toBe(true);

  const reopened = await activate(context);
  expect((await reopened.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([original]);
  expect(JSON.stringify(logs.flatMap((log) => log.mock.calls))).not.toContain(fakeSecret);
});
