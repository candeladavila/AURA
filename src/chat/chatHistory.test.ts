import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import initSqlJs from "sql.js";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { sendConversation } from "./conversation";
import { sendPrompt } from "./sendPrompt";

const origin = "https://proveedor.invalid";
const endpoint = "/v1/chat/completions";
const fakeSecret = "AKIA" + "EXAMPLE000000000";
const originalDispatcher = getGlobalDispatcher();
const hour = 60 * 60 * 1000;
const day = 24 * hour;

let directory: string;
let context: Parameters<typeof activate>[0];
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
  };
  provider = new MockAgent();
  provider.disableNetConnect();
  setGlobalDispatcher(provider);
});

afterEach(async () => {
  try {
    await deactivate();
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setGlobalDispatcher(originalDispatcher);
    await provider.close();
    await rm(directory, { recursive: true, force: true });
  }
});

it("persiste el título enmascarado sin renovar la fecha del chat", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Antes");
  await history.savePrompt(chat.id, "Primer mensaje");
  const saved = history.listChats()[0]!;
  const renamed = await Reflect.apply(Reflect.get(history, "renameChat"), history, [
    chat.id, `  Caso ${fakeSecret} clave-ficticia  `, ["clave-ficticia"],
  ]);
  expect(renamed).toBe(true);
  await deactivate();
  const reopened = await activate(context);
  const updated = reopened.listChats()[0]!;
  expect(updated.title).toContain("Caso <SECRET_");
  expect(updated.title).not.toContain(fakeSecret);
  expect(updated.title).not.toContain("clave-ficticia");
  expect(updated.lastActivityAt).toEqual(saved.lastActivityAt);
  expect(reopened.getMaskedMessages(chat.id).map(({ content }) => content)).toEqual(["Primer mensaje"]);
});

it("registra cada intento que llega al proveedor y conserva el historial al reabrir SQLite", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Prueba de historial");
  const options = {
    history, chatId: chat.id, text: `Revisa AWS=${fakeSecret}`,
    provider: { id: "simulado", chatCompletionsUrl: origin + endpoint }, model: "modelo",
    readChatApiKeys: async () => new Map([["simulado", "clave-ficticia"]]),
  };
  provider.get(origin).intercept({ path: endpoint, method: "POST" }).reply(503, {});
  const onPrepared = vi.fn<NonNullable<Parameters<typeof sendConversation>[0]["onPrepared"]>>();
  expect((await sendConversation({ ...options, onPrepared })).ok).toBe(false);
  const preparedPrompt = onPrepared.mock.calls[0]?.[0];
  if (!preparedPrompt) throw new Error("Falta el prompt preparado");

  provider.get(origin).intercept({ path: endpoint, method: "POST" }).reply(200, {
    choices: [{ message: { content: "Respuesta" } }],
    usage: { prompt_tokens: 14, completion_tokens: 2, total_tokens: 16 },
  });
  expect(await sendConversation({ ...options, text: "", preparedPrompt })).toMatchObject({ ok: true, reply: "Respuesta" });
  provider.assertNoPendingInterceptors();

  await deactivate();
  const reopened = await activate(context);
  const entries = await reopened.listRequests({ providerId: "simulado", model: "modelo", hasDetections: true });
  expect(entries).toHaveLength(2);
  expect(new Set(entries.map(({ id }) => id)).size).toBe(2);
  expect(entries).toEqual(expect.arrayContaining([
    expect.objectContaining({ tokens: { input: 14, output: 2, total: 16 } }),
    expect.objectContaining({ tokens: { input: null, output: null, total: null } }),
  ]));
  for (const entry of entries) {
    expect(entry).toMatchObject({
      chatId: chat.id, sentAt: expect.any(Number), pair: { providerId: "simulado", model: "modelo" },
      detections: [{ type: "aws-access-key-id", count: 1 }],
    });
  }
  expect(await reopened.listRequests({ hasDetections: false })).toEqual([]);
  expect(JSON.stringify(entries)).not.toContain(fakeSecret);
  expect(JSON.stringify(entries)).not.toContain("<SECRET_");
  await reopened.deleteChat(chat.id);
  expect(await reopened.listRequests()).toEqual([]);
});

it("borra todo el historial de peticiones sin borrar los chats (HU06-T05, revisión de la #204)", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Chat que se conserva");
  await history.recordRequest({
    id: "peticion-1", chatId: chat.id, sentAt: Date.now(), pair: { providerId: "simulado", model: "modelo" },
    tokens: { input: 1, output: 1, total: 2 },
  }, []);

  await history.deleteAllRequests();

  await deactivate();
  const reopened = await activate(context);
  expect(await reopened.listRequests()).toEqual([]);
  expect(reopened.listChats().map(({ id }) => id)).toEqual([chat.id]);
});

it("entrega la respuesta aunque falle el registro de la petición", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Registro fallido");
  const record = vi.spyOn(history, "recordRequest").mockRejectedValueOnce(new Error("detalle interno"));
  provider.get(origin).intercept({ path: endpoint, method: "POST" }).reply(200, {
    choices: [{ message: { content: "Respuesta disponible" } }],
    usage: { input_tokens: 0, output_tokens: 3 },
  });

  await expect(sendConversation({
    history, chatId: chat.id, text: "Hola",
    provider: { id: "simulado", chatCompletionsUrl: origin + endpoint }, model: "modelo",
    readChatApiKeys: async () => new Map([["simulado", "clave-ficticia"]]),
  })).resolves.toMatchObject({ ok: true, reply: "Respuesta disponible" });
  expect(record).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ tokens: { input: 0, output: 3, total: null } }), [],
  );
  expect(await history.listRequests()).toEqual([]);
  provider.assertNoPendingInterceptors();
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

it("solo restaura marcadores de la petición correspondiente, incluso con peticiones simultáneas", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Dos peticiones");
  const otherSecret = "ASIA" + "EXAMPLE000000001";
  const [first, second] = await Promise.all([
    history.savePrompt(chat.id, fakeSecret),
    history.savePrompt(chat.id, otherSecret),
  ]);
  expect(first.content).not.toBe(second.content);

  const unknown = "<SECRET_1>";
  const reply = `${first.content} / ${second.content} / ${unknown} / x${fakeSecret}x`;
  const masked = await history.saveReply(chat.id, first.requestId, reply);
  expect(masked.content).toBe(`${first.content} / ${second.content} / ${unknown} / x${first.content}x`);
  expect(history.getMaskedMessages(chat.id).map((message) => message.content))
    .toEqual([first.content, second.content, masked.content]);
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([
    fakeSecret,
    otherSecret,
    `${fakeSecret} / ${second.content} / ${unknown} / x${fakeSecret}x`,
  ]);
});

it("renueva el plazo con actividad y descarta los mapeos vencidos antes de guardar un nuevo prompt", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(0);
  const history = await activate(context);
  const chat = await history.createChat("Retención");
  const first = await history.savePrompt(chat.id, fakeSecret);

  vi.setSystemTime(29 * day);
  await history.savePrompt(chat.id, "Continúa");
  vi.setSystemTime(30 * day);
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content))
    .toEqual([fakeSecret, "Continúa"]);

  vi.setSystemTime(59 * day);
  await history.savePrompt(chat.id, fakeSecret);
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content))
    .toEqual([first.content, "Continúa", fakeSecret]);
});

it("elimina el mapeo caducado al arrancar y deja visible el marcador", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(0);
  const history = await activate(context);
  const chat = await history.createChat("Reapertura");
  const prompt = await history.savePrompt(chat.id, fakeSecret);
  await deactivate();

  vi.setSystemTime(30 * day);
  const reopened = await activate(context);
  expect(storedSecrets.size).toBe(0);
  expect((await reopened.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([prompt.content]);
});

it("borra los mapeos vencidos en segundo plano y permite eliminar un chat con su mapeo", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(0);
  const history = await activate(context);
  const old = await history.createChat("Caducado");
  await history.savePrompt(old.id, fakeSecret);
  await deactivate();

  vi.setSystemTime(30 * day - hour);
  const reopened = await activate(context);
  const recent = await reopened.createChat("Vigente");
  await reopened.savePrompt(recent.id, fakeSecret);
  expect(storedSecrets.size).toBe(2);
  await vi.advanceTimersByTimeAsync(hour);
  expect(storedSecrets.size).toBe(1);

  await reopened.deleteChat(recent.id);
  expect(storedSecrets.size).toBe(0);
  expect(reopened.getMaskedMessages(recent.id)).toEqual([]);
});

it("deja el historial enmascarado si el mapeo está dañado", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Mapeo dañado");
  const prompt = await history.savePrompt(chat.id, fakeSecret);
  vi.spyOn(context.secrets, "get").mockResolvedValueOnce(JSON.stringify([[prompt.requestId, [fakeSecret]]]));

  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([prompt.content]);
});

it("rechaza un guardado si falla el almacén seguro y permite reintentar", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Llavero inaccesible");
  vi.spyOn(context.secrets, "store").mockRejectedValueOnce(new Error(fakeSecret));
  const error: unknown = await history.savePrompt(chat.id, fakeSecret).catch((reason: unknown) => reason);

  expect(error).toBeInstanceOf(Error);
  expect(String(error)).toBe("Error: No se pudo guardar el mapeo del chat.");
  expect(history.getMaskedMessages(chat.id)).toEqual([]);
  await history.savePrompt(chat.id, fakeSecret);
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([fakeSecret]);
});

it("permite borrar el mapeo de inmediato y conservar el historial enmascarado", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Borrado del mapeo");
  const prompt = await history.savePrompt(chat.id, fakeSecret);

  await history.clearMapping(chat.id);
  expect(storedSecrets.size).toBe(0);
  expect(history.getMaskedMessages(chat.id)).toEqual([prompt]);
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([prompt.content]);
});

it("conserva mensajes anteriores a la incorporación del identificador de petición", async () => {
  const SQL = await initSqlJs();
  const legacyDatabase = new SQL.Database();
  try {
    legacyDatabase.run(`
      CREATE TABLE chats (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL, last_activity_at INTEGER NOT NULL
      );
      CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL
      );
    `);
    const now = Date.now();
    legacyDatabase.run("INSERT INTO chats VALUES (?, ?, ?, ?)", ["legacy", "Anterior", now, now]);
    legacyDatabase.run("INSERT INTO messages VALUES (?, ?, ?, ?, ?)", [1, "legacy", "user", "Valor <SECRET_1>", now]);
    await writeFile(join(directory, "aura.sqlite"), legacyDatabase.export());
  } finally {
    legacyDatabase.close();
  }

  const history = await activate(context);
  await history.savePrompt("legacy", fakeSecret);
  expect((await history.getMessagesForDisplay("legacy")).map((message) => message.content)).toEqual([
    "Valor <SECRET_1>",
    fakeSecret,
  ]);
});

it("permite encontrar un chat guardado tras reactivar la extensión", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Reabrir desde la lista");
  await history.savePrompt(chat.id, fakeSecret);
  await deactivate();

  const reopened = await activate(context);
  expect(reopened.listChats()).toMatchObject([{ id: chat.id, title: "Reabrir desde la lista" }]);
});

it("conserva el marcador si el plazo expira mientras se lee el mapeo", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(0);
  const history = await activate(context);
  const chat = await history.createChat("Caducidad durante la lectura");
  const prompt = await history.savePrompt(chat.id, fakeSecret);

  vi.setSystemTime(30 * day - 1);
  vi.spyOn(context.secrets, "get").mockImplementationOnce(async (key) => {
    vi.setSystemTime(30 * day);
    return storedSecrets.get(key);
  });
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content)).toEqual([prompt.content]);
  expect(storedSecrets.size).toBe(0);
});


it("oculta valores de otras peticiones del chat sin restaurar sus marcadores en la respuesta", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Secretos de todo el chat");
  const otherSecret = "ASIA" + "EXAMPLE000000001";
  const first = await history.savePrompt(chat.id, fakeSecret);
  const second = await history.savePrompt(chat.id, otherSecret);
  const reply = await history.saveReply(chat.id, second.requestId,
    `${first.content} / x${fakeSecret}x / x${otherSecret}x`);

  expect(reply.content.includes(fakeSecret)).toBe(false);
  expect(reply.content.includes(otherSecret)).toBe(false);
  expect(JSON.stringify(history.getMaskedMessages(chat.id)).includes(fakeSecret)).toBe(false);
  expect(JSON.stringify(history.getMaskedMessages(chat.id)).includes(otherSecret)).toBe(false);
  const displayed = await history.getMessagesForDisplay(chat.id);
  expect(displayed[2]?.content).toBe(`${first.content} / x${first.content}x / x${otherSecret}x`);
  const db = await readFile(join(directory, "aura.sqlite"));
  expect(db.includes(fakeSecret)).toBe(false);
  expect(db.includes(otherSecret)).toBe(false);
});


it("descarta una respuesta pendiente tras borrar el mapeo aunque haya nuevas peticiones", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Respuesta después del borrado");
  const pending = await history.savePrompt(chat.id, fakeSecret);
  await history.clearMapping(chat.id);
  const next = await history.savePrompt(chat.id, "Continúa sin secretos");

  await expect(history.saveReply(chat.id, pending.requestId, `x${fakeSecret}x`))
    .rejects.toThrow("El mapeo de la petición ya no está disponible.");
  await history.saveReply(chat.id, next.requestId, "Respuesta sin secretos");
  expect(history.getMaskedMessages(chat.id).map((message) => message.content))
    .toEqual([pending.content, next.content, "Respuesta sin secretos"]);
  expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content))
    .toEqual([pending.content, next.content, "Respuesta sin secretos"]);
  expect((await readFile(join(directory, "aura.sqlite"))).includes(fakeSecret)).toBe(false);
});


it.each(["antes de guardar", "durante la lectura"])(
  "descarta una respuesta pendiente si el mapeo caduca %s", async (when) => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(0);
    const history = await activate(context);
    const chat = await history.createChat("Respuesta caducada");
    const prompt = await history.savePrompt(chat.id, fakeSecret);
    vi.setSystemTime(when === "antes de guardar" ? 30 * day : 30 * day - 1);
    if (when === "durante la lectura") {
      vi.spyOn(context.secrets, "get").mockImplementationOnce(async (key) => {
        vi.setSystemTime(30 * day);
        return storedSecrets.get(key);
      });
    }

    await expect(history.saveReply(chat.id, prompt.requestId, `x${fakeSecret}x`))
      .rejects.toThrow("El mapeo de la petición ya no está disponible.");
    expect(history.getMaskedMessages(chat.id)).toEqual([prompt]);
    expect((await history.getMessagesForDisplay(chat.id)).map((message) => message.content))
      .toEqual([prompt.content]);
    expect((await readFile(join(directory, "aura.sqlite"))).includes(fakeSecret)).toBe(false);
    expect(storedSecrets.size).toBe(0);
  },
);


it("enmascara un secreto conocido en un nuevo prompt con marcadores propios antes de guardar y enviar", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Secreto repetido en otro prompt");
  const first = await history.savePrompt(chat.id, fakeSecret);
  const original = `x${fakeSecret}x / ${first.content}`;
  const second = await history.savePrompt(chat.id, original);

  expect(second.content.includes(fakeSecret)).toBe(false);
  expect(second.content).toBe(`x<SECRET_${second.requestId}_1>x / ${first.content}`);
  expect(JSON.stringify(history.getMaskedMessages(chat.id)).includes(fakeSecret)).toBe(false);
  const body = JSON.stringify({ model: "simulado", messages: [{ role: "user", content: second.content }] });
  expect(body.includes(fakeSecret)).toBe(false);
  provider.get(origin).intercept({ path: endpoint, method: "POST", body })
    .reply(200, { choices: [{ message: { content: "Respuesta simulada" } }] });
  await expect(sendPrompt({
    provider: { id: "simulado", chatCompletionsUrl: origin + endpoint },
    model: "simulado",
    prompt: second.content,
  }, { getApiKey: async () => "clave-inventada-del-proveedor" })).resolves.toBe("Respuesta simulada");
  provider.assertNoPendingInterceptors();
  expect((await readFile(join(directory, "aura.sqlite"))).includes(fakeSecret)).toBe(false);

  await deactivate();
  const reopened = await activate(context);
  expect((await reopened.getMessagesForDisplay(chat.id)).map((message) => message.content))
    .toEqual([fakeSecret, original]);
});
