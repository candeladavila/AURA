import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWithOptions } from "node:util";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { maskRequest, type MaskedText } from "../masking/mask-secrets";
import { optimizePrompt, type OptimizationResult } from "../optimization/optimizePrompt";
import { tokenCounterFor } from "../optimization/tokenCounters";
import { sendConversation } from "./conversation";
import type { ModelPair } from "./pairChooser";

vi.mock("node:crypto", async (importOriginal) => ({
  ...await importOriginal<typeof import("node:crypto")>(),
  randomUUID: vi.fn(),
}));

beforeEach(() => {
  // El UUID forma parte del marcador y afecta al conteo de tokens.
  let sequence = 0;
  vi.mocked(randomUUID).mockImplementation(
    () => `0b1c2d3e-0000-4000-8000-${String(++sequence).padStart(12, "0")}`,
  );
});

const reply = "Respuesta simulada";
const origin = "https://proveedor.invalid";
const awsKey = "AKIA" + "EXAMPLE000000000";
const temporaryAwsKey = "ASIA" + "EXAMPLE000000001";
const openai = {
  providerId: "openai", model: "gpt-4.1", protocol: "chat-completions",
  path: "/v1/chat/completions", response: { choices: [{ message: { content: reply } }] },
} as const;
const anthropic = {
  providerId: "anthropic", model: "claude-sonnet-5", protocol: "anthropic-messages",
  path: "/v1/messages", response: { content: [{ type: "text", text: reply }] },
} as const;

type Paragraphs = readonly [string, string];
type PromptFixture = {
  original: Paragraphs;
  masked(requestId: string): Paragraphs;
  secrets: readonly string[];
};

function withExtraWhitespace([first, second]: Paragraphs): string {
  return `${first}   \n\n\n\n${second}  `;
}

function markerOccurrences(text: string): string[] {
  return text.match(/<SECRET_[^<>\s]*>/g) ?? [];
}

const instruction = "Resume el cambio en dos frases.";
const withoutSecrets: PromptFixture = {
  original: [instruction, instruction],
  masked: () => [instruction, instruction],
  secrets: [],
};

const withDistinctSecrets: PromptFixture = {
  original: ["Explica el cambio sin incluir las claves.", `AWS=${awsKey}; sesión=${temporaryAwsKey}.`],
  masked: (id) => ["Explica el cambio sin incluir las claves.", `AWS=<SECRET_${id}_1>; sesión=<SECRET_${id}_2>.`],
  secrets: [awsKey, temporaryAwsKey],
};

function withRepeatedMarker(): PromptFixture {
  const { content: marker } = maskRequest(awsKey);
  return {
    original: [`Compara ${marker} con ${temporaryAwsKey}.`, `Vuelve a comparar ${marker}.`],
    masked: (id) => [`Compara ${marker} con <SECRET_${id}_1>.`, `Vuelve a comparar ${marker}.`],
    // El marcador de AWS ya entra enmascarado. Solo temporaryAwsKey se envía al enmascarador en claro.
    secrets: [temporaryAwsKey],
  };
}

async function measure(id: string, pair: ModelPair, original: MaskedText, sent: MaskedText) {
  const counter = tokenCounterFor(pair);
  if (!counter) throw new Error("Falta el contador de la pareja.");
  const before = await counter.count(original);
  const after = await counter.count(sent);
  const tokens = { before, after, counterId: counter.id, estimate: counter.estimate };
  if (process.env.AURA_OPTIMIZATION_EVIDENCE === "1") {
    const difference = before - after;
    process.stdout.write(`KPI4 ${JSON.stringify({
      id, ...pair, ...tokens, difference, percent: before > 0 ? 100 * difference / before : null,
    })}\n`);
  }
  return tokens;
}

async function sendCase(
  id: string, target: typeof openai | typeof anthropic, fixture: PromptFixture, failOptimization = false,
) {
  const directory = await mkdtemp(join(tmpdir(), "aura-hu05-t06-"));
  const previousDispatcher = getGlobalDispatcher();
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);

  const logMethods = ["debug", "error", "info", "log", "warn"] as const;
  const logs = logMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  try {
    const secrets = new Map<string, string>();
    const history = await activate({
      globalStorageUri: { fsPath: directory },
      secrets: {
        get: async (id) => secrets.get(id),
        store: async (id, value) => { secrets.set(id, value); },
        delete: async (id) => { secrets.delete(id); },
      },
    });
    const chat = await history.createChat("Prueba HU05-T06");
    const pair = { providerId: target.providerId, model: target.model };
    let outgoingBody = "";
    agent.get(origin).intercept({
      path: target.path, method: "POST",
      body: (body) => { outgoingBody = body; return true; },
    }).reply(200, target.response);

    const observed: { result?: OptimizationResult } = {};
    const optimize = vi.fn<typeof optimizePrompt>(async (input, counterFor) => {
      if (failOptimization) throw new Error(`Fallo sintético con ${temporaryAwsKey}`);
      observed.result = await optimizePrompt(input, counterFor);
      return observed.result;
    });
    const text = withExtraWhitespace(fixture.original);
    const result = await sendConversation({
      history, chatId: chat.id, text, model: pair.model,
      provider: { id: pair.providerId, url: `${origin}${target.path}`, protocol: target.protocol },
      readChatApiKeys: async () => new Map([[pair.providerId, "clave-ficticia-de-prueba"]]),
      optimize,
    });

    agent.assertNoPendingInterceptors();
    const [savedPrompt] = history.getMaskedMessages(chat.id).filter(({ role }) => role === "user");
    if (!savedPrompt?.requestId) throw new Error("Falta el identificador de la petición guardada.");
    const diagnostics = logs.flatMap(({ mock }) => mock.calls).map((args) =>
      formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null, showHidden: true }, ...args),
    ).join("\n");
    const sqlite = await readFile(join(directory, "aura.sqlite"));
    for (const secret of fixture.secrets) {
      expect(outgoingBody.includes(secret), "la petición omite el valor original").toBe(false);
      expect(diagnostics.includes(secret), "los logs omiten el valor original").toBe(false);
      expect(savedPrompt.content.includes(secret), "content omite el valor original").toBe(false);
      expect(savedPrompt.optimizedContent?.includes(secret) ?? false, "optimized_content omite el valor original").toBe(false);
      expect(sqlite.includes(Buffer.from(secret)), "SQLite omite el valor original").toBe(false);
    }

    const masked = fixture.masked(savedPrompt.requestId);
    const original = withExtraWhitespace(masked);
    expect(savedPrompt.content).toBe(original);
    expect(optimize).toHaveBeenCalledExactlyOnceWith({ prompt: original, pair }, tokenCounterFor);
    expect((await history.getMessagesForDisplay(chat.id))[0]?.content).toBe(text);

    const request = JSON.parse(outgoingBody) as { model?: string; messages?: { role?: string; content?: unknown }[] };
    expect(request).toMatchObject({ model: pair.model, messages: [{ role: "user", content: expect.any(String) }] });
    const outgoingPrompt = request.messages?.[0]?.content;
    if (typeof outgoingPrompt !== "string") throw new Error("Falta el prompt en la petición saliente.");
    expect(markerOccurrences(outgoingPrompt), "se conserva la secuencia completa de marcadores").toEqual(markerOccurrences(original));

    if (failOptimization) {
      expect(outgoingPrompt).toBe(original);
      expect(savedPrompt.optimizedContent).toBeUndefined();
      expect(result).toEqual({
        ok: true, reply, notice: "No se pudo optimizar el prompt; se ha enviado sin optimizar.",
      });
      await measure(id, pair, savedPrompt.content, savedPrompt.content);
    } else {
      const expected = masked.join("\n\n");
      expect(outgoingPrompt).not.toBe(original);
      expect(outgoingPrompt).toBe(expected);
      expect(savedPrompt.optimizedContent).toBe(expected);
      expect(result).toEqual({ ok: true, reply });
      if (observed.result?.status !== "optimized" || savedPrompt.optimizedContent === undefined) {
        throw new Error("El optimizador real debe aplicar el cambio conservador de prosa.");
      }
      const measured = await measure(id, pair, savedPrompt.content, savedPrompt.optimizedContent);
      expect(observed.result.tokens).toEqual(measured);
      expect(measured.after).toBeLessThan(measured.before);
    }
  } finally {
    logs.forEach((log) => log.mockRestore());
    setGlobalDispatcher(previousDispatcher);
    await agent.close();
    await deactivate();
    await rm(directory, { recursive: true, force: true });
  }
}

it.each([
  { id: "OPT-01", description: "optimiza la prosa sin secretos", target: openai, fixture: () => withoutSecrets },
  { id: "OPT-02", description: "envía el optimizado con dos marcadores distintos", target: openai, fixture: () => withDistinctSecrets },
  { id: "OPT-03", description: "envía el optimizado con marcadores repetidos en orden", target: anthropic, fixture: withRepeatedMarker },
])("$id · $description", async ({ id, target, fixture }) => {
  await sendCase(id, target, fixture());
});

it("OPT-04 · el optimizador mantiene vacío el prompt", async () => {
  const { content, mapping } = maskRequest("");
  const pair = { providerId: openai.providerId, model: openai.model };
  const result = await optimizePrompt({ prompt: content, pair }, tokenCounterFor);
  expect(mapping.size).toBe(0);
  expect(result).toEqual({ status: "unchanged", reason: "empty", original: "", optimized: "" });
  expect(await measure("OPT-04", pair, content, result.optimized)).toMatchObject({ before: 0, after: 0 });
});

it("OPT-P01 · el fallo del optimizador conserva la privacidad y emite O-01", async () => {
  await sendCase("OPT-P01", openai, withDistinctSecrets, true);
});
