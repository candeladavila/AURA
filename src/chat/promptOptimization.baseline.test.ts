import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatWithOptions } from "node:util";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { maskRequest, unmaskRequest } from "../masking/mask-secrets";
import { sendConversation } from "./conversation";

const redundant = "Resume el cambio en dos frases. Resume el cambio en dos frases.";
const awsKey = "AKIA" + "EXAMPLE000000000";
const temporaryAwsKey = "ASIA" + "EXAMPLE000000001";
const multiSecret = `Explica el cambio sin incluir las claves. Explica el cambio sin incluir las claves. AWS=${awsKey}; sesión=${temporaryAwsKey}.`;

function maskedMultiSecret(requestId: string): string {
  return `Explica el cambio sin incluir las claves. Explica el cambio sin incluir las claves. AWS=<SECRET_${requestId}_1>; sesión=<SECRET_${requestId}_2>.`;
}

function markerOccurrences(text: string): string[] {
  return (text.match(/<SECRET_[0-9a-f-]{36}_[1-9][0-9]*>/g) ?? []).sort();
}

// Estos casos verifican la entrada al futuro optimizador (HU05-T03).
it.each([
  { id: "OPT-01", text: redundant },
  { id: "OPT-04", text: "" },
])("$id · conserva la entrada sin secretos durante el enmascarado", ({ text }) => {
  const { content, mapping } = maskRequest(text);
  expect(content).toBe(text);
  expect(markerOccurrences(content)).toEqual([]);
  expect(mapping.size).toBe(0);
});

it("OPT-02 · sustituye cada secreto por su marcador de petición", () => {
  const { content, mapping, requestId } = maskRequest(multiSecret);
  expect(markerOccurrences(content)).toEqual([`<SECRET_${requestId}_1>`, `<SECRET_${requestId}_2>`]);
  expect(content).toBe(maskedMultiSecret(requestId));
  expect(unmaskRequest(content, mapping)).toBe(multiSecret);
});

it("OPT-03 · conserva dos apariciones del mismo marcador ya generado", () => {
  const { content: marker, mapping } = maskRequest(awsKey);
  const input = `Compara el valor ${marker} con el valor ${marker}.`;
  const prepared = maskRequest(input);

  expect(markerOccurrences(prepared.content)).toEqual([marker, marker]);
  expect(prepared.content).toBe(input);
  expect(unmaskRequest(prepared.content, mapping)).toBe(`Compara el valor ${awsKey} con el valor ${awsKey}.`);
});

it("OPT-P01 · el envío actual entrega el texto enmascarado y omite ambos secretos de los logs", async () => {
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
    const origin = "https://proveedor.invalid";
    let outgoingBody = "";
    agent.get(origin).intercept({
      path: "/chat", method: "POST",
      body: (body) => { outgoingBody = body; return true; },
    }).reply(200, { choices: [{ message: { content: "Respuesta simulada" } }] });

    const result = await sendConversation({
      history, chatId: chat.id, text: multiSecret, model: "modelo-simulado",
      provider: { id: "simulado", chatCompletionsUrl: `${origin}/chat` },
      credentials: { getApiKey: async () => "clave-ficticia-de-prueba" },
    });

    agent.assertNoPendingInterceptors();
    const diagnostics = logs.flatMap(({ mock }) => mock.calls).map((args) =>
      formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null, showHidden: true }, ...args),
    ).join("\n");
    for (const secret of [awsKey, temporaryAwsKey]) {
      expect(outgoingBody.includes(secret), "la petición omite el valor original").toBe(false);
      expect(diagnostics.includes(secret), "los logs omiten el valor original").toBe(false);
    }
    const savedPrompt = history.getMaskedMessages(chat.id).find(({ role }) => role === "user");
    if (!savedPrompt?.requestId) throw new Error("Falta el identificador de la petición guardada.");
    const expected = maskedMultiSecret(savedPrompt.requestId);
    const request = JSON.parse(outgoingBody) as { model?: string; messages?: { role?: string; content?: unknown }[] };
    expect(request).toMatchObject({ model: "modelo-simulado", messages: [{ role: "user", content: expect.any(String) }] });
    const outgoingPrompt = request.messages?.[0]?.content;
    if (typeof outgoingPrompt !== "string") throw new Error("Falta el prompt en la petición saliente.");
    expect(markerOccurrences(outgoingPrompt)).toEqual(markerOccurrences(expected));
    expect(savedPrompt.content).toBe(expected);
    expect(result).toEqual({ ok: true, reply: "Respuesta simulada" });
  } finally {
    vi.restoreAllMocks();
    setGlobalDispatcher(previousDispatcher);
    await agent.close();
    await deactivate();
    await rm(directory, { recursive: true, force: true });
  }
});
