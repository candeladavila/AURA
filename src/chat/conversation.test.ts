import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { maskSecrets } from "../masking/mask-secrets";
import * as conversation from "./conversation";
import type { DetectionReport } from "./detectionReport";

const origin = "https://proveedor.invalid";
const originalDispatcher = getGlobalDispatcher();
let directory: string;
let agent: MockAgent;

it.each([true, false])("notifica solo tipos tras enmascarar y sigue enviando si falla la incidencia (detecciones: %s)", async (detect) => {
  const cache = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: { get: async (key) => cache.get(key), store: async (key, value) => { cache.set(key, value); },
      delete: async (key) => { cache.delete(key); } },
  });
  const chat = await history.createChat("Prueba");
  const secret = "AKIA" + "EXAMPLE000000000";
  let storedPrompt: string | undefined;
  const reportIncidents = vi.fn(async (_types: readonly string[], _detectedAt: string) => {
    storedPrompt = history.getMaskedMessages(chat.id)[0]?.content;
    throw new Error("Fallo simulado");
  });
  agent.get(origin).intercept({ path: "/chat", method: "POST" }).reply(200, {
    choices: [{ message: { content: "Recibido" } }],
  });
  const options = {
    history, chatId: chat.id, text: detect ? `AWS=${secret}\nAWS=${secret}` : "Hola", model: "simulado",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", "clave-ficticia"]]),
    reportIncidents,
  };
  await expect(conversation.sendConversation(options)).resolves.toMatchObject({ ok: true, reply: "Recibido" });
  agent.assertNoPendingInterceptors();
  if (detect) {
    expect(reportIncidents).toHaveBeenCalledExactlyOnceWith(["aws-access-key-id"], expect.stringMatching(/^\d{4}-.*Z$/));
    expect(storedPrompt).toContain("<SECRET_");
    expect(storedPrompt).not.toContain(secret);
  } else {
    expect(reportIncidents).not.toHaveBeenCalled();
  }
});

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-conversacion-"));
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  await deactivate();
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
  await rm(directory, { recursive: true, force: true });
});

it("presenta el error del proveedor sin añadir una respuesta exitosa al chat", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  const chat = await history.createChat("Prueba");
  agent.get(origin).intercept({ path: "/chat", method: "POST" }).reply(503, {
    choices: [{ message: { content: "No debe mostrarse" } }],
  });

  const run: unknown = Reflect.get(conversation, "sendConversation");
  expect(run).toBeTypeOf("function");
  if (typeof run !== "function") throw new Error("El flujo de conversación no está disponible.");
  const result: unknown = await run({
    history, chatId: chat.id, text: "Hola", model: "modelo-simulado",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", "clave-ficticia"]]),
  });

  expect(result).toEqual({ ok: false, message: "El proveedor no devolvió una respuesta válida." });
  expect((await history.getMessagesForDisplay(chat.id)).map(({ role, content }) => ({ role, content })))
    .toEqual([{ role: "user", content: "Hola" }]);
  agent.assertNoPendingInterceptors();
});

it("envía el prompt enmascarado y conserva la respuesta en el chat", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  const chat = await history.createChat("Prueba");
  const fakeSecret = "AKIA" + "EXAMPLE000000000";
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => {
      const parsed: unknown = JSON.parse(body);
      expect(JSON.stringify(parsed)).not.toContain(fakeSecret);
      expect(parsed).toMatchObject({ model: "modelo-simulado", messages: [{ role: "user" }] });
      expect(JSON.stringify(parsed)).toContain("<SECRET_");
      return true;
    },
  }).reply(200, { choices: [{ message: { content: "Respuesta simulada" } }] });

  const result = await conversation.sendConversation({
    history, chatId: chat.id, text: `AWS=${fakeSecret}`, model: "modelo-simulado",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", "clave-ficticia"]]),
  });
  expect(result).toEqual({ ok: true, reply: "Respuesta simulada" });
  expect((await history.getMessagesForDisplay(chat.id)).map(({ role, content }) => ({ role, content })))
    .toEqual([{ role: "user", content: `AWS=${fakeSecret}` }, { role: "assistant", content: "Respuesta simulada" }]);
  agent.assertNoPendingInterceptors();
});

it("muestra restaurado el marcador de la respuesta correspondiente a la petición", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key) => secrets.get(key),
      store: async (key, value) => { secrets.set(key, value); },
      delete: async (key) => { secrets.delete(key); },
    },
  });
  const chat = await history.createChat("Prueba");
  const fakeSecret = "AKIA" + "EXAMPLE000000000";
  let maskedPrompt = "";
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => { maskedPrompt = JSON.parse(body).messages[0].content; return true; },
  }).reply(200, () => ({ choices: [{ message: { content: maskedPrompt } }] }));

  const result = await conversation.sendConversation({
    history, chatId: chat.id, text: `AWS=${fakeSecret}`, model: "modelo-simulado",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", "clave-ficticia"]]),
  });
  expect(result).toEqual({ ok: true, reply: `AWS=${fakeSecret}` });
  expect(JSON.stringify(history.getMaskedMessages(chat.id))).not.toContain(fakeSecret);
  agent.assertNoPendingInterceptors();
});

it("mantiene oculta la API Key aunque el proveedor devuelva el marcador correspondiente", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (id) => secrets.get(id),
      store: async (id, value) => { secrets.set(id, value); },
      delete: async (id) => { secrets.delete(id); },
    },
  });
  const chat = await history.createChat("Prueba");
  const key = "AKIA" + "EXAMPLE000000000";
  let maskedPrompt = "";
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    body: (body) => {
      maskedPrompt = JSON.parse(body).messages[0].content;
      return maskedPrompt.startsWith("AWS=<SECRET_") && !body.includes(key);
    },
  }).reply(200, () => ({ choices: [{ message: { content: maskedPrompt } }] }));
  const result = await conversation.sendConversation({
    history, chatId: chat.id, text: `AWS=${key}`, model: "modelo-simulado",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", key]]),
  });
  expect(result).toEqual({ ok: true, reply: "AWS=<SECRET_API_KEY>" });
  agent.assertNoPendingInterceptors();
});

it("elimina la clave sin patrón del historial SQLite antes de guardar el prompt", async () => {
  const secrets = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (id) => secrets.get(id),
      store: async (id, value) => { secrets.set(id, value); },
      delete: async (id) => { secrets.delete(id); },
    },
  });
  const chat = await history.createChat("Prueba");
  const key = "credencial-ficticia-sin-patron";
  const text = `Revisa ${key}`;
  expect(maskSecrets(text)).toBe(text);
  agent.get(origin).intercept({
    path: "/chat", method: "POST",
    headers: { authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: "modelo", messages: [{ role: "user", content: "Revisa <SECRET_API_KEY>" }] }),
  }).reply(200, { choices: [{ message: { content: "Revisa <SECRET_API_KEY>" } }] });

  const result = await conversation.sendConversation({
    history, chatId: chat.id, text, model: "modelo",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", key]]),
  });

  expect(result).toEqual({ ok: true, reply: "Revisa <SECRET_API_KEY>" });
  expect(JSON.stringify(history.getMaskedMessages(chat.id)).includes(key)).toBe(false);
  expect((await history.getMessagesForDisplay(chat.id)).map(({ content }) => content))
    .toEqual(["Revisa <SECRET_API_KEY>", "Revisa <SECRET_API_KEY>"]);
  expect(JSON.stringify([...secrets.values()]).includes(key)).toBe(false);
  agent.assertNoPendingInterceptors();
});

it("conserva la ubicación original de otra detección tras la clave del proveedor", async () => {
  const values = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (id) => values.get(id),
      store: async (id, value) => { values.set(id, value); },
      delete: async (id) => { values.delete(id); },
    },
  });
  const chat = await history.createChat("Prueba");
  const key = "credencial-ficticia-sin-patron";
  const awsKey = "AKIA" + "EXAMPLE000000000";
  const text = `Proveedor=${key} AWS=${awsKey}`;
  agent.get(origin).intercept({ path: "/chat", method: "POST" })
    .reply(200, { choices: [{ message: { content: "Respuesta" } }] });
  let report: DetectionReport | undefined;
  const result = await conversation.sendConversation({
    history, chatId: chat.id, text, model: "modelo",
    provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
    readChatApiKeys: async () => new Map([["simulado", key]]),
    onReport: (value) => { report = value; },
  });

  expect(result).toEqual({ ok: true, reply: "Respuesta" });
  expect(report?.detections).toEqual([expect.objectContaining({
    type: "aws-access-key-id", location: { line: 1, column: text.indexOf(awsKey) + 1 },
  })]);
  expect(JSON.stringify([...values.values()]).includes(key)).toBe(false);
  expect((await history.getMessagesForDisplay(chat.id))[0]?.content).toBe(`Proveedor=<SECRET_API_KEY> AWS=${awsKey}`);
  agent.assertNoPendingInterceptors();
});
