import { inspect } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { sendPrompt, type PromptRequest } from "./sendPrompt";

const origin = "https://proveedor.invalid";
const path = "/v1/chat/completions";
const request: PromptRequest = {
  provider: { id: "proveedor-simulado", chatCompletionsUrl: origin + path },
  model: "modelo-de-prueba",
  prompt: "Explica el uso de <SECRET_1>" as PromptRequest["prompt"],
};
const testKey = "clave-inventada-para-pruebas";
const credentials = { getApiKey: vi.fn(async (_providerId: string) => testKey) };
const originalDispatcher = getGlobalDispatcher();
const logMethods = ["log", "error", "warn", "info", "debug"] as const;
let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  credentials.getApiKey.mockClear();
  for (const method of logMethods) vi.spyOn(console, method).mockImplementation(() => {});
});

afterEach(async () => {
  const diagnostics = inspect(logMethods.flatMap((method) => vi.mocked(console[method]).mock.calls), { depth: null });
  vi.restoreAllMocks();
  setGlobalDispatcher(originalDispatcher);
  await agent.close();
  expect(diagnostics.includes(testKey)).toBe(false);
  expect(diagnostics.toLowerCase().includes("authorization")).toBe(false);
});

it("envía el modelo y el prompt enmascarado al proveedor seleccionado y devuelve su respuesta", async () => {
  agent.get(origin).intercept({
    path,
    method: "POST",
    headers: { authorization: `Bearer ${testKey}`, "content-type": "application/json" },
    body: (body) => {
      expect(JSON.parse(body)).toEqual({ model: request.model, messages: [{ role: "user", content: request.prompt }] });
      return true;
    },
  }).reply(200, { choices: [{ message: { content: "Respuesta del proveedor simulado" } }] });

  await expect(sendPrompt(request, credentials)).resolves.toBe("Respuesta del proveedor simulado");
  expect(credentials.getApiKey).toHaveBeenCalledExactlyOnceWith(request.provider.id);
  agent.assertNoPendingInterceptors();
});

it("devuelve un error de red sin exponer la cabecera que acompañaba al fallo", async () => {
  agent.get(origin).intercept({ path, method: "POST" })
    .replyWithError(new Error(`Authorization: Bearer ${testKey}`));
  await expectSafeError(sendPrompt(request, credentials), "NETWORK");
  agent.assertNoPendingInterceptors();
});

async function expectSafeError(operation: Promise<string>, code: string) {
  const error = await operation.catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(Error);
  const diagnostic = inspect(error, { showHidden: true, depth: null });
  expect(diagnostic.includes(testKey)).toBe(false);
  expect(diagnostic.includes("Authorization:")).toBe(false);
  expect(Reflect.get(error as Error, "code")).toBe(code);
}

it.each([401, 403])("devuelve un error de autenticación seguro ante un HTTP %i", async (status) => {
  agent.get(origin).intercept({ path, method: "POST" })
    .reply(status, { error: { message: `Authorization: Bearer ${testKey}` } });
  await expectSafeError(sendPrompt(request, credentials), "AUTHENTICATION");
  agent.assertNoPendingInterceptors();
});

it.each([
  ["sin clave", async (): Promise<undefined> => undefined],
  ["con el almacén inaccesible", async () => { throw new Error(testKey); }],
] as const)("detiene la petición %s antes de enviarla", async (_case, getApiKey) => {
  const transport = vi.spyOn(globalThis, "fetch");
  await expectSafeError(sendPrompt(request, { getApiKey }), "AUTHENTICATION");
  expect(transport).not.toHaveBeenCalled();
});

it.each(["http://proveedor.invalid/chat", "ruta-relativa", "https://usuario@proveedor.invalid/chat"])(
  "rechaza el destino inválido %s antes de consultar la clave",
  async (chatCompletionsUrl) => {
    const provider = { ...request.provider, chatCompletionsUrl };
    const transport = vi.spyOn(globalThis, "fetch");
    await expectSafeError(sendPrompt({ ...request, provider }, credentials), "ENDPOINT");
    expect(credentials.getApiKey).not.toHaveBeenCalled();
    expect(transport).not.toHaveBeenCalled();
  },
);

it("impide reenviar la petición si el proveedor redirige el POST", async () => {
  const destination = vi.fn(() => ({ choices: [{ message: { content: "Destino inesperado" } }] }));
  agent.get(origin).intercept({ path, method: "POST" })
    .reply(307, "", { headers: { location: origin + "/otro-destino" } });
  agent.get(origin).intercept({ path: "/otro-destino", method: "POST" }).reply(200, destination);
  await expectSafeError(sendPrompt(request, credentials), "NETWORK");
  expect(destination).not.toHaveBeenCalled();
});

it.each([
  [503, { choices: [{ message: { content: "No es una respuesta válida" } }] }],
  [200, `Error del proveedor. Authorization: Bearer ${testKey}`],
  [200, { choices: [] }],
  [200, { choices: [{ message: { content: null } }] }],
] as const)("devuelve un error seguro si el proveedor falla o devuelve contenido inválido (caso %#)", async (status, body) => {
  agent.get(origin).intercept({ path, method: "POST" }).reply(status, body);
  await expectSafeError(sendPrompt(request, credentials), "PROVIDER");
  agent.assertNoPendingInterceptors();
});

it("trata como fallo de red una desconexión mientras se lee el cuerpo", async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) { controller.error(new Error(testKey)); },
  });
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body));
  await expectSafeError(sendPrompt(request, credentials), "NETWORK");
});

it("comunica el fallo del proveedor aunque la respuesta HTTP incluya contenido de apariencia válida", async () => {
  agent.get(origin).intercept({ path, method: "POST" }).reply(503, {
    choices: [{ message: { content: "Esta respuesta no debe mostrarse" } }],
  });

  await expect(sendPrompt(request, credentials)).rejects.toMatchObject({
    name: "ProviderError",
    code: "PROVIDER",
    message: "El proveedor no devolvió una respuesta válida.",
  });
  agent.assertNoPendingInterceptors();
});
