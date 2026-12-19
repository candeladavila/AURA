import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWithOptions } from "node:util";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import type { Memento } from "vscode";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import type { ChatHistory } from "../chat/chatHistory";
import { sendConversation } from "../chat/conversation";
import { SecretStorageCredentialStore } from "../credentials/secretStorageCredentialStore";
import { createConnectionChecker } from "./connectivityAdapter";
import { ProvidersService } from "./providersService";

// HU09-T11: alta, comprobación de conexión y envío para cada uno de los cinco proveedores, con los
// módulos reales encadenados y los proveedores simulados en sus direcciones del catálogo.
// Las claves son inventadas y se construyen a trozos para que nadie las confunda con claves reales.

interface ProviderCase {
  id: string;
  name: string;
  model: string;
  key: string;
  /** Dirección del listado de modelos con la que se comprueba la conexión. */
  models: { origin: string; path: string };
  /** Dirección del chat, del catálogo de HU09-T09. */
  chat: { origin: string; path: string };
  /** Cabeceras con las que debe viajar la clave, y solo esas. */
  auth: (key: string) => Record<string, string>;
  /** Respuesta del proveedor cuando rechaza la clave en la comprobación. */
  rejected: { status: number; body?: unknown };
  /** Cuerpo de una respuesta de chat correcta en el protocolo del proveedor. */
  reply: (text: string) => unknown;
}

const chatCompletionsReply = (text: string) => ({ choices: [{ message: { content: text } }] });
const bearer = (key: string) => ({ authorization: `Bearer ${key}` });

const providers: ProviderCase[] = [
  {
    id: "openai", name: "OpenAI", model: "gpt-4.1-mini", key: "sk-" + "test-FAKE-openai-" + "0000000000a1",
    models: { origin: "https://api.openai.com", path: "/v1/models" },
    chat: { origin: "https://api.openai.com", path: "/v1/chat/completions" },
    auth: bearer, rejected: { status: 401 }, reply: chatCompletionsReply,
  },
  {
    id: "anthropic", name: "Anthropic", model: "claude-sonnet-5", key: "sk-ant-" + "test-FAKE-anthropic-" + "000000b2",
    models: { origin: "https://api.anthropic.com", path: "/v1/models" },
    chat: { origin: "https://api.anthropic.com", path: "/v1/messages" },
    auth: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
    rejected: { status: 401 },
    reply: (text) => ({ content: [{ type: "text", text }] }),
  },
  {
    id: "gemini", name: "Gemini", model: "gemini-3.6-flash", key: "AIza" + "FAKEgeminiTest" + "000000000000c3",
    models: { origin: "https://generativelanguage.googleapis.com", path: "/v1beta/models" },
    chat: { origin: "https://generativelanguage.googleapis.com", path: "/v1beta/openai/chat/completions" },
    auth: bearer,
    rejected: { status: 400, body: { error: { details: [{ reason: "API_KEY_INVALID" }] } } },
    reply: chatCompletionsReply,
  },
  {
    id: "groq", name: "Groq", model: "openai/gpt-oss-20b", key: "gsk_" + "FAKEgroqTest" + "0000000000000d4",
    models: { origin: "https://api.groq.com", path: "/openai/v1/models" },
    chat: { origin: "https://api.groq.com", path: "/openai/v1/chat/completions" },
    auth: bearer, rejected: { status: 401 }, reply: chatCompletionsReply,
  },
  {
    id: "deepseek", name: "DeepSeek", model: "deepseek-flash", key: "sk-" + "test-FAKE-deepseek-" + "00000000e5",
    models: { origin: "https://api.deepseek.com", path: "/models" },
    chat: { origin: "https://api.deepseek.com", path: "/chat/completions" },
    auth: bearer, rejected: { status: 401 }, reply: chatCompletionsReply,
  },
];

/** La conexión de Gemini se comprueba con su propia cabecera; su chat usa el endpoint compatible, con Bearer. */
const connectivityAuth = (provider: ProviderCase, key: string): Record<string, string> =>
  provider.id === "gemini" ? { "x-goog-api-key": key } : provider.auth(key);

const AUTH_HEADERS = ["authorization", "x-api-key", "x-goog-api-key"];
const LOG_METHODS = ["debug", "error", "info", "log", "warn"] as const;
const originalDispatcher = getGlobalDispatcher();

interface Sent {
  origin: string;
  path: string;
  headers: Record<string, string>;
  body: string;
}

let directory: string;
let agent: MockAgent;
let secretEntries: Map<string, string>;
let stateEntries: Map<string, unknown>;
let service: ProvidersService;
let history: ChatHistory;
let sent: Sent[];
let logs: ReturnType<typeof vi.spyOn>[];

function lowerCaseHeaders(headers: unknown): Record<string, string> {
  const entries = Array.isArray(headers)
    ? (headers as string[]).flatMap((value, index, all) => (index % 2 === 0 ? [[value, all[index + 1] ?? ""]] : []))
    : Object.entries((headers ?? {}) as Record<string, string>);
  return Object.fromEntries(entries.map(([name, value]) => [String(name).toLowerCase(), String(value)]));
}

/** Simula una respuesta del proveedor y registra la petición que la provoca. */
function answer(origin: string, path: string, method: "GET" | "POST", status: number, body?: unknown) {
  agent.get(origin).intercept({ path, method }).reply((request) => {
    sent.push({ origin, path, headers: lowerCaseHeaders(request.headers), body: String(request.body ?? "") });
    return { statusCode: status, data: body === undefined ? "" : JSON.stringify(body) };
  });
}

/** Simula un fallo de red y, aun así, registra la petición para comprobar adónde viajó la clave. */
function failNetwork(origin: string, path: string, method: "GET" | "POST"): Sent {
  const request: Sent = { origin, path, headers: {}, body: "" };
  sent.push(request);
  agent.get(origin).intercept({
    path, method,
    headers: (headers) => { request.headers = lowerCaseHeaders(headers); return true; },
  }).replyWithError(new Error("ECONNRESET"));
  return request;
}

const maskedKey = (key: string) => "••••••••" + key.slice(-4);

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-hu09-t11-"));
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  sent = [];
  logs = LOG_METHODS.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  secretEntries = new Map();
  stateEntries = new Map();
  const secrets = {
    get: async (key: string) => secretEntries.get(key),
    store: async (key: string, value: string) => { secretEntries.set(key, value); },
    delete: async (key: string) => { secretEntries.delete(key); },
  };
  const state = {
    get<T>(key: string, fallback?: T): T | undefined {
      return (stateEntries.get(key) as T | undefined) ?? fallback;
    },
    update: async (key: string, value: unknown) => { stateEntries.set(key, structuredClone(value)); },
  } as Pick<Memento, "get" | "update">;
  service = new ProvidersService(state, new SecretStorageCredentialStore(secrets), createConnectionChecker());
  history = await activate({ globalStorageUri: { fsPath: directory }, secrets });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await deactivate();
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
  await rm(directory, { recursive: true, force: true });
});

describe.each(providers)("$name", (provider) => {
  describe("alta (CP-01 a CP-03)", () => {
    it("con una clave válida comprueba la conexión con su autenticación y guarda la clave solo en SecretStorage", async () => {
      answer(provider.models.origin, provider.models.path, "GET", 200, { data: [] });

      const result = await service.addProvider(provider.id, [provider.model], provider.key);

      expect(result).toEqual({ ok: true });
      expect(sent).toHaveLength(1);
      expect(sent[0]?.headers).toMatchObject(connectivityAuth(provider, provider.key));
      expect(await service.listProviders()).toEqual([
        expect.objectContaining({ id: provider.id, status: "valid", models: [provider.model], maskedApiKey: maskedKey(provider.key) }),
      ]);
      expect(secretEntries.get(`aura.apiKey.${provider.id}`)).toBe(provider.key);
      agent.assertNoPendingInterceptors();
    });

    it("con una clave rechazada responde invalid-key y no guarda nada", async () => {
      answer(provider.models.origin, provider.models.path, "GET", provider.rejected.status, provider.rejected.body);

      const result = await service.addProvider(provider.id, [provider.model], provider.key);

      expect(result).toEqual({ ok: false, reason: "invalid-key" });
      expect(await service.listProviders()).toEqual([]);
      expect([...secretEntries.values()].join("\n")).not.toContain(provider.key);
    });

    it("con un fallo de red responde network y no guarda nada", async () => {
      failNetwork(provider.models.origin, provider.models.path, "GET");

      const result = await service.addProvider(provider.id, [provider.model], provider.key);

      expect(result).toEqual({ ok: false, reason: "network" });
      expect(await service.listProviders()).toEqual([]);
      expect([...secretEntries.values()].join("\n")).not.toContain(provider.key);
    });
  });

  describe("envío (CP-04 y CP-05)", () => {
    it("envía el modelo elegido y el prompt enmascarado con su autenticación y devuelve la respuesta", async () => {
      const chat = await addAndOpenChat(provider);
      answer(provider.chat.origin, provider.chat.path, "POST", 200, provider.reply(`Respuesta de ${provider.name}`));

      const result = await send(provider, chat, `Revisa esta configuración: AWS_ACCESS_KEY_ID=${AWS_KEY}`);

      expect(result).toEqual({ ok: true, reply: `Respuesta de ${provider.name}` });
      const request = sent.at(-1)!;
      expect(request.origin + request.path).toBe(provider.chat.origin + provider.chat.path);
      expect(request.headers).toMatchObject(provider.auth(provider.key));
      const body = JSON.parse(request.body) as { model: string; messages: { content: string }[] };
      expect(body.model).toBe(provider.model);
      expect(body.messages[0]?.content).toMatch(/AWS_ACCESS_KEY_ID=<SECRET_[0-9a-f-]+_1>/);
      expect(request.body).not.toContain(AWS_KEY);
      agent.assertNoPendingInterceptors();
    });

    it("si el proveedor falla, devuelve un error fijo y no guarda respuesta", async () => {
      const chat = await addAndOpenChat(provider);
      answer(provider.chat.origin, provider.chat.path, "POST", 500, { error: { message: "fallo interno simulado" } });

      const result = await send(provider, chat, "Hola");

      expect(result).toEqual({ ok: false, message: "El proveedor no devolvió una respuesta válida." });
      expect((await history.getMessagesForDisplay(chat.id)).map(({ role }) => role)).toEqual(["user"]);
    });
  });
});

describe.each(providers)("$name · la clave no sale de su sitio (CP-06, caso crítico)", (provider) => {
  it("tras alta, cambio de clave rechazado, envío, fallo y prueba de conexión, la clave solo viaja en su cabecera a su proveedor", async () => {
    const outcomes: unknown[] = [];
    // globalState se revisa tras cada operación: una escritura posterior podría borrar el rastro de una fuga.
    const stateSnapshots: string[] = [];
    const record = async (run: () => Promise<unknown>) => {
      outcomes.push(await run().catch((error: unknown) => error));
      stateSnapshots.push(JSON.stringify([...stateEntries]));
    };

    const chat = await addAndOpenChat(provider);
    stateSnapshots.push(JSON.stringify([...stateEntries]));
    // La clave rechazada también la escribe el usuario: es otro secreto que vigilar.
    const rejectedKey = provider.key.slice(0, -4) + "zzzz";
    answer(provider.models.origin, provider.models.path, "GET", provider.rejected.status, provider.rejected.body);
    await record(() => service.updateApiKey(provider.id, rejectedKey));
    // El usuario pega por error la clave del proveedor en el prompt.
    answer(provider.chat.origin, provider.chat.path, "POST", 200, provider.reply("Respuesta simulada"));
    await record(() => send(provider, chat, `Mi clave es ${provider.key}, ¿por qué no funciona?`));
    answer(provider.chat.origin, provider.chat.path, "POST", 500, { error: { message: `fallo con ${provider.key}` } });
    await record(() => send(provider, chat, "Otra pregunta"));
    const lostRequest = failNetwork(provider.models.origin, provider.models.path, "GET");
    await record(() => service.testConnection(provider.id));
    await record(() => service.listProviders());
    outcomes.push(await history.getMessagesForDisplay(chat.id));
    await deactivate();

    const leaks: Record<string, string> = {
      "resultados, errores y listados": JSON.stringify(outcomes, (_name, value: unknown) =>
        value instanceof Error ? { ...value, errorName: value.name, errorMessage: value.message } : value),
      logs: logs.flatMap(({ mock }) => mock.calls).map((args) =>
        formatWithOptions({ depth: null, maxStringLength: null, showHidden: true }, ...args)).join("\n"),
      globalState: stateSnapshots.join("\n"),
      "cuerpos enviados": sent.map(({ body }) => body).join("\n"),
      "historial en disco": (await import("node:fs/promises").then(({ readFile }) =>
        readFile(join(directory, "aura.sqlite")))).toString("latin1"),
    };
    // expect.soft: si hay una fuga, el informe muestra todos los sitios donde aparece, no solo el primero.
    const keys = { "clave guardada": provider.key, "clave rechazada": rejectedKey };
    for (const [keyName, key] of Object.entries(keys)) {
      for (const [place, text] of Object.entries(leaks)) {
        expect.soft(text.includes(key), `${keyName} de ${provider.name} presente en ${place}`).toBe(false);
      }
    }

    // El fallo de red de la prueba de conexión también queda registrado y se comprueba como las demás.
    expect(lostRequest.headers, `No se registró la petición con fallo de red de ${provider.name}`)
      .toMatchObject(connectivityAuth(provider, provider.key));
    for (const [keyName, key] of Object.entries(keys)) {
      const withKey = sent.filter(({ headers }) => Object.values(headers).some((value) => value.includes(key)));
      expect(withKey.length, `Ninguna petición de ${provider.name} llevó su ${keyName}`).toBeGreaterThan(0);
      for (const request of withKey) {
        const authHeaders = Object.fromEntries(Object.entries(request.headers).filter(([name]) => AUTH_HEADERS.includes(name)));
        expect.soft([provider.models.origin, provider.chat.origin], `${keyName} de ${provider.name} enviada a otro servidor`)
          .toContain(request.origin);
        const expected = request.path === provider.models.path ? connectivityAuth(provider, key) : provider.auth(key);
        const expectedAuth = Object.fromEntries(Object.entries(expected).filter(([name]) => AUTH_HEADERS.includes(name)));
        expect.soft(authHeaders, `Cabeceras de autenticación de ${provider.name} con su ${keyName}`).toEqual(expectedAuth);
      }
    }
  });
});

// Clave de AWS inventada que el usuario pega en el prompt; el enmascarado la sustituye por un marcador.
const AWS_KEY = "AKIA" + "FICTICIO00000001";

/** Da de alta el proveedor con su clave y abre un chat nuevo. */
async function addAndOpenChat(provider: ProviderCase) {
  answer(provider.models.origin, provider.models.path, "GET", 200, { data: [] });
  expect(await service.addProvider(provider.id, [provider.model], provider.key)).toEqual({ ok: true });
  return history.createChat(`Chat con ${provider.name}`);
}

/** Envía el texto al proveedor con la dirección de chat de su entrada del catálogo y la clave guardada. */
async function send(provider: ProviderCase, chat: { id: string }, text: string) {
  const entry = (await service.listCatalog()).find(({ id }) => id === provider.id);
  if (!entry?.chat) throw new Error(`El catálogo no tiene dirección de chat para ${provider.name}.`);
  return sendConversation({
    history, chatId: chat.id, text, model: provider.model,
    provider: { id: provider.id, ...entry.chat }, readChatApiKeys: () => service.readChatApiKeys(),
  });
}
