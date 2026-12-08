import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWithOptions } from "node:util";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { maskRequest } from "../masking/mask-secrets";
import { optimizePrompt } from "../optimization/optimizePrompt";
import { tokenCounterFor } from "../optimization/tokenCounters";
import { sendConversation } from "./conversation";

const origin = "https://proveedor.invalid";
const path = "/v1/chat/completions";
const pair = { providerId: "openai", model: "gpt-4.1" };
const reply = "Respuesta simulada";
const firstSecret = "AKIA" + "EXAMPLE000000000";
const secondSecret = "ASIA" + "EXAMPLE000000001";
const originalDispatcher = getGlobalDispatcher();

let directory: string;
let agent: MockAgent;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-formatos-protegidos-"));
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
});

afterEach(async () => {
  vi.restoreAllMocks();
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
  await deactivate();
  await rm(directory, { recursive: true, force: true });
});

async function sendProtectedPrompt(text: string) {
  const values = new Map<string, string>();
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (id) => values.get(id),
      store: async (id, value) => { values.set(id, value); },
      delete: async (id) => { values.delete(id); },
    },
  });
  const chat = await history.createChat("Prueba de formatos");
  const logs = (["debug", "error", "info", "log", "warn"] as const)
    .map((method) => vi.spyOn(console, method).mockImplementation(() => {}));

  let body = "";
  agent.get(origin).intercept({
    path, method: "POST",
    body: (value) => { body = value; return true; },
  }).reply(200, { choices: [{ message: { content: reply } }] });

  const optimize = vi.fn(optimizePrompt);
  const result = await sendConversation({
    history, chatId: chat.id, text, model: pair.model,
    provider: { id: pair.providerId, url: `${origin}${path}`, protocol: "chat-completions" },
    readChatApiKeys: async () => new Map([[pair.providerId, "clave-ficticia-de-prueba"]]),
    optimize,
  });

  agent.assertNoPendingInterceptors();
  // La igualdad exacta también exige que la respuesta del chat no incluya notice (O-01).
  expect(result).toEqual({ ok: true, reply });
  const [user] = history.getMaskedMessages(chat.id).filter(({ role }) => role === "user");
  if (!user?.requestId) throw new Error("Falta el identificador de la petición guardada.");
  expect(optimize).toHaveBeenCalledExactlyOnceWith({ prompt: user.content, pair }, tokenCounterFor);
  const input = optimize.mock.calls[0]?.[0].prompt;
  const optimization = await optimize.mock.results[0]?.value;
  if (input === undefined || !optimization) throw new Error("Falta la ejecución del optimizador real.");

  const diagnostics = logs.flatMap(({ mock }) => mock.calls).map((args) =>
    formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null, showHidden: true }, ...args),
  ).join("\n");
  expect(body.includes(secondSecret), "la petición omite el valor original").toBe(false);
  expect(diagnostics.includes(secondSecret), "los logs omiten el valor original").toBe(false);
  expect(user.content.includes(secondSecret), "content omite el valor original").toBe(false);
  expect(user.optimizedContent?.includes(secondSecret) ?? false, "optimized_content omite el valor original").toBe(false);

  const request = JSON.parse(body) as { model?: string; messages?: { role?: string; content?: unknown }[] };
  expect(request).toMatchObject({ model: pair.model, messages: [{ role: "user", content: expect.any(String) }] });
  const sent = request.messages?.[0]?.content;
  if (typeof sent !== "string") throw new Error("Falta el prompt en la petición saliente.");
  return { input, sent, user, optimization };
}

function markerOccurrences(text: string): string[] {
  return text.match(/<SECRET_[^<>\s]*>/g) ?? [];
}

it("HTML pre se conserva íntegro y devuelve unsafe sin aviso O-01", async () => {
  const text = [
    "Explica esta salida.   ", "", "", "", "Señala dos detalles.", "",
    "<pre>", "Primera línea\t  ", "", "", `AWS=${secondSecret}   `, "</pre>",
  ].join("\n");

  const { input, sent, user, optimization } = await sendProtectedPrompt(text);
  const expected = text.replace(secondSecret, `<SECRET_${user.requestId}_1>`);
  expect(input).toBe(expected);
  expect(optimization).toEqual({ status: "unchanged", reason: "unsafe", original: expected, optimized: expected });
  expect(sent).toBe(expected);
  expect(user.optimizedContent).toBeUndefined();
});

async function sendMarkdownAndJson(eol: "\n" | "\r\n") {
  // firstSecret solo genera un marcador de otra petición, que entra en este chat ya enmascarado.
  const { content: repeated } = maskRequest(firstSecret);
  const markdown = [
    "  ~~~text", `    valor=${repeated}\t  `, "", "", "    la sangría cuenta  ", "  ~~~\t ",
  ].join(eol);
  const json = (value: string) => [
    "{", `  "credencial": "${value}",\t  `, "", "", '  "reintentos": 2  ', "}",
  ].join(eol);
  const lastParagraph = `Comprueba de nuevo ${repeated}.`;
  const originalProse = ["Resume el cambio.   ", "", "", "", "Incluye una explicación breve."].join(eol);
  const optimizedProse = ["Resume el cambio.", "", "Incluye una explicación breve."].join(eol);
  const makePrompt = (prose: string, value: string) => [prose, markdown, json(value), lastParagraph].join(eol.repeat(2));

  const { input, sent, user, optimization } = await sendProtectedPrompt(makePrompt(originalProse, secondSecret));
  const distinct = `<SECRET_${user.requestId}_1>`;
  expect(input).toBe(makePrompt(originalProse, distinct));
  expect(markerOccurrences(input)).toEqual([repeated, distinct, repeated]);
  expect(markerOccurrences(sent), "se conserva el orden y las repeticiones de los marcadores")
    .toEqual(markerOccurrences(input));
  expect(sent, "el bloque Markdown conserva sus espacios y saltos").toContain(markdown);
  expect(sent, "el bloque JSON conserva sus espacios y saltos").toContain(json(distinct));

  return { input, sent, user, optimization, expectedOptimized: makePrompt(optimizedProse, distinct) };
}

it("LF optimiza la prosa y conserva íntegros Markdown, JSON y marcadores", async () => {
  const { input, sent, user, optimization, expectedOptimized } = await sendMarkdownAndJson("\n");

  expect(optimization.status).toBe("optimized");
  if (optimization.status !== "optimized") throw new Error("Falta la medida del prompt optimizado.");
  expect(optimization.tokens.after).toBeLessThan(optimization.tokens.before);
  expect(sent).not.toBe(input);
  expect(sent).toBe(expectedOptimized);
  expect(user.optimizedContent).toBe(sent);
});

it("CRLF devuelve unchanged y conserva el original enmascarado íntegro", async () => {
  const { input, sent, user, optimization } = await sendMarkdownAndJson("\r\n");

  expect(optimization).toMatchObject({ status: "unchanged", original: input, optimized: input });
  expect(sent).toBe(input);
  expect(user.optimizedContent).toBeUndefined();
});

const unclosedFence = ["Explica el bloque.", "", "~~~text", "contenido  "];

it("una valla sin cerrar con LF se envía íntegra por seguridad", async () => {
  const { input, sent, user, optimization } = await sendProtectedPrompt(unclosedFence.join("\n"));

  expect(optimization).toMatchObject({ status: "unchanged", reason: "unsafe" });
  expect(sent).toBe(input);
  expect(user.optimizedContent).toBeUndefined();
});

it.fails("#120 · una valla sin cerrar con CRLF conserva íntegro el original enmascarado", async () => {
  const { input, sent } = await sendProtectedPrompt(unclosedFence.join("\r\n"));

  expect(sent, "el cuerpo con CRLF conserva los espacios finales").toBe(input);
});
