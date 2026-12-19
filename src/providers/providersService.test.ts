import type { Memento } from "vscode";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { validateConnectivity } from "../chat/sendPrompt";
import { SecretStorageCredentialStore } from "../credentials/secretStorageCredentialStore";
import { ProviderValidationError, ProvidersService, type ConnectionResult, type ProviderCredentials } from "./providersService";

const models = ["gpt-4.1", "gpt-4.1-mini"];
const fakeKey = "clave-ficticia-de-pruebas-a1b2";
const replacement = "otra-clave-totalmente-ficticia-c3d4";

function memoryState() {
  const values = new Map<string, unknown>();
  return {
    get<T>(key: string, fallback?: T): T | undefined {
      return (values.get(key) as T | undefined) ?? fallback;
    },
    update: vi.fn(async (key: string, value: unknown) => { values.set(key, structuredClone(value)); }),
  } as Pick<Memento, "get" | "update">;
}

function memoryCredentials() {
  const keys = new Map<string, string>();
  const credentials = {
    getApiKey: vi.fn(async (id: string) => keys.get(id)),
    getMaskedApiKey: vi.fn(async (id: string) => keys.has(id) ? "••••••••" + keys.get(id)!.slice(-4) : undefined),
    saveApiKey: vi.fn(async (id: string, key: string) => { keys.set(id, key); }),
    deleteApiKey: vi.fn(async (id: string) => { keys.delete(id); }),
  };
  return { credentials, keys };
}

function setup() {
  const state = memoryState();
  const { credentials, keys } = memoryCredentials();
  const check = vi.fn(async (_id: string, _key: string): Promise<ConnectionResult> => ({ ok: true }));
  return { state, credentials, check, keys, service: new ProvidersService(state, credentials, check) };
}

it("persiste altas, ediciones y bajas entre instancias y solo muestra claves enmascaradas", async () => {
  const { service, state, credentials, check } = setup();
  expect((await service.listCatalog()).map(({ id }) => id)).toEqual(["openai", "anthropic", "gemini", "groq", "deepseek"]);
  expect(await service.addProvider("openai", models, " " + fakeKey + "\n")).toEqual({ ok: true });
  expect(check).toHaveBeenCalledWith("openai", fakeKey);
  expect(credentials.saveApiKey).toHaveBeenCalledWith("openai", fakeKey);
  const reopened = new ProvidersService(state, credentials, check);
  expect(await reopened.listProviders()).toEqual([{
    id: "openai", name: "OpenAI", models, status: "valid",
    lastCheckedAt: expect.any(String), maskedApiKey: "••••••••a1b2",
  }]);
  expect(credentials.getApiKey).not.toHaveBeenCalled();
  expect(state.get("aura.providers")).toEqual([{
    id: "openai", name: "OpenAI", models, status: "valid", lastCheckedAt: expect.any(String),
  }]);

  await reopened.updateModels("openai", models.slice(1));
  expect(check).toHaveBeenCalledTimes(1);
  expect(await reopened.updateApiKey("openai", replacement)).toEqual({ ok: true });
  expect(await service.listProviders()).toMatchObject([{ models: models.slice(1), maskedApiKey: "••••••••c3d4" }]);
  await reopened.deleteProvider("openai");
  expect(await service.listProviders()).toEqual([]);
  expect(credentials.deleteApiKey).toHaveBeenCalledWith("openai");
});

it("elimina la configuración de facturación antes de dar de baja el proveedor", async () => {
  const { state, credentials, check } = setup();
  const removeBilling = vi.fn<(id: string) => Promise<void>>()
    .mockRejectedValueOnce(new Error("No se pudo borrar del almacén seguro."))
    .mockResolvedValueOnce(undefined);
  const service = new ProvidersService(state, credentials, check, removeBilling);
  await service.addProvider("openai", models, fakeKey);
  await expect(service.deleteProvider("openai")).rejects.toThrow();
  expect(await service.listProviders()).toMatchObject([{ id: "openai", maskedApiKey: "••••••••a1b2" }]);

  await service.deleteProvider("openai");
  expect(removeBilling).toHaveBeenLastCalledWith("openai");
  expect(await service.listProviders()).toEqual([]);
});

it.each([
  { id: "openai", name: "OpenAI", model: "gpt-4.1" },
  { id: "anthropic", name: "Anthropic", model: "claude-sonnet-5" },
  { id: "gemini", name: "Gemini", model: "gemini-3.6-flash" },
  { id: "groq", name: "Groq", model: "openai/gpt-oss-20b" },
  { id: "deepseek", name: "DeepSeek", model: "deepseek-flash" },
])("permite gestionar $name y solo devuelve su clave enmascarada", async ({ id, name, model }) => {
  const { service, check } = setup();
  const entry = (await service.listCatalog()).find((provider) => provider.id === id);
  expect(entry).toMatchObject({ name, models: expect.arrayContaining([model]) });
  await expect(service.addProvider(id, [model], fakeKey)).resolves.toEqual({ ok: true });
  await expect(service.updateApiKey(id, replacement)).resolves.toEqual({ ok: true });
  await expect(service.testConnection(id)).resolves.toEqual({ ok: true });
  expect(check).toHaveBeenLastCalledWith(id, replacement);
  expect(await service.listProviders()).toEqual([{
    id, name, models: [model], status: "valid",
    lastCheckedAt: expect.any(String), maskedApiKey: "••••••••c3d4",
  }]);
  await service.deleteProvider(id);
  expect(await service.listProviders()).toEqual([]);
});

it("rechaza datos inválidos sin cambiar la configuración ni validar la conexión", async () => {
  const { service, state, check } = setup();
  await service.addProvider("openai", models, fakeKey);
  const before = await service.listProviders();
  vi.mocked(state.update).mockClear();
  check.mockClear();

  await expect(service.addProvider("desconocido", models, fakeKey)).rejects.toBeInstanceOf(ProviderValidationError);
  await expect(service.addProvider("openai", models, fakeKey)).rejects.toBeInstanceOf(ProviderValidationError);
  await expect(service.updateModels("openai", [])).rejects.toBeInstanceOf(ProviderValidationError);
  await expect(service.updateModels("openai", ["modelo-ajeno"])).rejects.toBeInstanceOf(ProviderValidationError);
  await expect(service.updateModels("openai", ["gpt-4.1", "gpt-4.1"])).rejects.toBeInstanceOf(ProviderValidationError);
  await expect(service.updateApiKey("openai", "  ")).rejects.toBeInstanceOf(ProviderValidationError);
  await expect(service.deleteProvider("gemini")).rejects.toBeInstanceOf(ProviderValidationError);
  expect(await service.listProviders()).toEqual(before);
  expect(state.update).not.toHaveBeenCalled();
  expect(check).not.toHaveBeenCalled();
});

it("conserva proveedor y clave si falla la comprobación de conectividad", async () => {
  const { service, credentials, check, keys } = setup();
  check.mockResolvedValueOnce({ ok: false, reason: "network" });
  expect(await service.addProvider("openai", models, fakeKey)).toEqual({ ok: false, reason: "network" });
  expect(await service.listProviders()).toEqual([]);
  await service.addProvider("openai", models, fakeKey);
  const before = await service.listProviders();
  credentials.saveApiKey.mockClear();
  check.mockResolvedValueOnce({ ok: false, reason: "invalid-key" });
  expect(await service.updateApiKey("openai", replacement)).toEqual({ ok: false, reason: "invalid-key" });
  expect(credentials.saveApiKey).not.toHaveBeenCalled();
  expect(await service.listProviders()).toEqual(before);
  expect(keys.get("openai")).toBe(fakeKey);
});

it("revierte la clave si falla la escritura de la configuración en un alta, cambio o baja", async () => {
  const { service, state, keys } = setup();
  vi.mocked(state.update).mockRejectedValueOnce(new Error(fakeKey));
  await expect(service.addProvider("openai", models, fakeKey)).rejects.toThrow("No se pudo guardar la configuración.");
  expect(keys.has("openai")).toBe(false);
  await service.addProvider("openai", models, fakeKey);
  const before = await service.listProviders();
  vi.mocked(state.update).mockRejectedValueOnce(new Error(replacement));
  await expect(service.updateApiKey("openai", replacement)).rejects.toThrow("No se pudo guardar la configuración.");
  expect(keys.get("openai")).toBe(fakeKey);
  vi.mocked(state.update).mockRejectedValueOnce(new Error(fakeKey));
  await expect(service.deleteProvider("openai")).rejects.toThrow("No se pudo guardar la configuración.");
  expect(keys.get("openai")).toBe(fakeKey);
  expect(await service.listProviders()).toEqual(before);
});

it("serializa altas simultáneas y las copias devueltas no modifican el catálogo ni los datos", async () => {
  const { service } = setup();
  const catalog = await service.listCatalog();
  catalog.find(({ id }) => id === "openai")!.models.length = 0;
  const gemini = catalog.find(({ id }) => id === "gemini")!;
  await Promise.all([
    service.addProvider("openai", models, fakeKey),
    service.addProvider("gemini", gemini.models, replacement),
  ]);
  const providers = await service.listProviders();
  providers.find(({ id }) => id === "openai")!.models.length = 0;
  expect(await service.listProviders()).toMatchObject([{ id: "openai", models }, { id: "gemini" }]);
});

it("recupera la configuración si globalState cambia su caché antes de rechazar la escritura", async () => {
  const { service, state, keys } = setup();
  const update = vi.mocked(state.update);
  const updateCache = update.getMockImplementation()!;
  await service.addProvider("openai", models, fakeKey);
  const before = await service.listProviders();
  update.mockImplementationOnce(async (key, value) => {
    await updateCache(key, value);
    throw new Error("Fallo al persistir.");
  });

  await expect(service.updateApiKey("openai", replacement)).rejects.toThrow("No se pudo guardar la configuración.");
  expect(await service.listProviders()).toEqual(before);
  expect(update).toHaveBeenCalledTimes(3);
  expect(keys.get("openai")).toBe(fakeKey);
});

it("vuelve a comprobar la clave guardada y actualiza el estado y la fecha de la comprobación", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const { service, check } = setup();
    vi.setSystemTime(new Date("2026-11-20T10:00:00.000Z"));
    await service.addProvider("openai", models, fakeKey);
    check.mockClear();

    vi.setSystemTime(new Date("2026-11-27T10:00:00.000Z"));
    check.mockResolvedValueOnce({ ok: false, reason: "invalid-key" });
    expect(await service.testConnection("openai")).toEqual({ ok: false, reason: "invalid-key" });
    expect(check).toHaveBeenCalledExactlyOnceWith("openai", fakeKey);
    expect(await service.listProviders()).toMatchObject([
      { status: "invalid", lastCheckedAt: "2026-11-27T10:00:00.000Z", maskedApiKey: "••••••••a1b2" },
    ]);

    vi.setSystemTime(new Date("2026-11-28T10:00:00.000Z"));
    expect(await service.testConnection("openai")).toEqual({ ok: true });
    expect(await service.listProviders()).toMatchObject([{ status: "valid", lastCheckedAt: "2026-11-28T10:00:00.000Z" }]);
  } finally {
    vi.useRealTimers();
  }
});

it("comprobar la conexión no cambia la clave guardada", async () => {
  const { service, credentials, keys } = setup();
  await service.addProvider("openai", models, fakeKey);
  credentials.saveApiKey.mockClear();
  credentials.deleteApiKey.mockClear();

  await service.testConnection("openai");

  expect(credentials.saveApiKey).not.toHaveBeenCalled();
  expect(credentials.deleteApiKey).not.toHaveBeenCalled();
  expect(keys.get("openai")).toBe(fakeKey);
});

it("trata como error del proveedor una comprobación que lanza una excepción", async () => {
  const { service, check } = setup();
  await service.addProvider("openai", models, fakeKey);
  check.mockRejectedValueOnce(new Error(fakeKey));

  expect(await service.testConnection("openai")).toEqual({ ok: false, reason: "provider-error" });
  expect(await service.listProviders()).toMatchObject([{ status: "invalid" }]);
});

it("no comprueba un proveedor sin configurar ni uno sin clave", async () => {
  const { service, check, keys } = setup();
  await expect(service.testConnection("openai")).rejects.toBeInstanceOf(ProviderValidationError);
  await service.addProvider("openai", models, fakeKey);
  keys.delete("openai");
  check.mockClear();

  await expect(service.testConnection("openai")).rejects.toThrow("El proveedor no tiene API Key.");
  expect(check).not.toHaveBeenCalled();
});

// Conecta los contratos públicos de HU09-T03 y HU09-T05 en el montaje de prueba.
const endpoint = { id: "openai", modelsUrl: "https://proveedor.invalid/v1/models" };
type ConnectionChecker = ConstructorParameters<typeof ProvidersService>[2];

// HU09-T07 publica el adaptador de producción. Cuando está presente, se le inyecta
// solo la URL del proveedor simulado y se ejerce la misma traducción que en la UI.
async function createTestChecker(): Promise<ConnectionChecker> {
  if (!existsSync(join(__dirname, "connectivityAdapter.ts"))) return checkSimulatedProvider;
  const { createConnectionChecker } = await vi.importActual<{
    createConnectionChecker(options: { endpoints: Record<string, string> }): ConnectionChecker;
  }>("./connectivityAdapter");
  return createConnectionChecker({ endpoints: { [endpoint.id]: endpoint.modelsUrl } });
}

async function checkSimulatedProvider(id: string, apiKey: string): Promise<ConnectionResult> {
  if (id !== endpoint.id) return { ok: false, reason: "provider-error" };
  const status = await validateConnectivity({ ...endpoint, id }, { apiKey });
  switch (status) {
    case "valid": return { ok: true };
    case "invalid": return { ok: false, reason: "invalid-key" };
    case "network_error": return { ok: false, reason: "network" };
    case "provider_error": return { ok: false, reason: "provider-error" };
  }
}

function createSecureCredentials(): ProviderCredentials {
  const entries = new Map<string, string>();
  return new SecretStorageCredentialStore({
    get: async (id) => entries.get(id),
    store: async (id, value) => { entries.set(id, value); },
    delete: async (id) => { entries.delete(id); },
  });
}

function providerIntegrationCases(createCredentials: () => ProviderCredentials) {
  const previousDispatcher = getGlobalDispatcher();
  let agent: MockAgent;
  let credentials: ProviderCredentials;
  let state: ReturnType<typeof memoryState>;
  let check: ConnectionChecker;
  let service: ProvidersService;
  const logMethods = ["debug", "error", "info", "log", "warn"] as const;

  beforeEach(async () => {
    agent = new MockAgent();
    agent.disableNetConnect();
    setGlobalDispatcher(agent);
    for (const method of logMethods) vi.spyOn(console, method).mockImplementation(() => {});
    state = memoryState();
    credentials = createCredentials();
    check = await createTestChecker();
    service = new ProvidersService(state, credentials, check);
  });

  afterEach(async () => {
    const logs = logMethods.flatMap((method) => vi.mocked(console[method]).mock.calls);
    const publicWrites = vi.mocked(state.update).mock.calls;
    const diagnostics = inspect([logs, publicWrites], { depth: null });
    vi.restoreAllMocks();
    setGlobalDispatcher(previousDispatcher);
    await agent.close();
    expect(diagnostics.includes(fakeKey) || diagnostics.includes(replacement)).toBe(false);
  });

  function modelsRequest(key: string) {
    return agent.get("https://proveedor.invalid").intercept({
      path: "/v1/models", method: "GET", headers: { authorization: `Bearer ${key}` },
    });
  }

  it("da de alta con la clave validada, recupera la vista enmascarada y elimina la credencial", async () => {
    modelsRequest(fakeKey).reply(200, {});
    await expect(service.addProvider("openai", models, fakeKey)).resolves.toEqual({ ok: true });
    await service.updateModels("openai", models.slice(1));
    const reopened = new ProvidersService(state, credentials, check);
    const view = await reopened.listProviders();
    expect(view).toMatchObject([{ id: "openai", status: "valid", models: [models[1]], maskedApiKey: "••••••••a1b2" }]);
    expect(JSON.stringify(view).includes(fakeKey)).toBe(false);
    expect(JSON.stringify(state.get("aura.providers")).includes(fakeKey)).toBe(false);
    modelsRequest(fakeKey).reply(200, {});
    await expect(validateConnectivity(endpoint, credentials)).resolves.toBe("valid");
    await reopened.deleteProvider("openai");
    expect(await service.listProviders()).toEqual([]);
    expect((await credentials.getApiKey("openai")) === undefined).toBe(true);
    expect(agent.pendingInterceptors().length).toBe(0);
  });

  it("usa la nueva clave tras una rotación aceptada y muestra su valor enmascarado", async () => {
    modelsRequest(fakeKey).reply(200, {});
    await service.addProvider("openai", models, fakeKey);
    modelsRequest(replacement).reply(200, {});
    await expect(service.updateApiKey("openai", replacement)).resolves.toEqual({ ok: true });
    modelsRequest(replacement).reply(200, {});
    await expect(validateConnectivity(endpoint, credentials)).resolves.toBe("valid");
    expect(await service.listProviders()).toMatchObject([{ maskedApiKey: "••••••••c3d4" }]);
    expect(agent.pendingInterceptors().length).toBe(0);
  });

  it.each([401, 403])("conserva la clave anterior si el proveedor rechaza la nueva con HTTP %i", async (status) => {
    modelsRequest(fakeKey).reply(200, {});
    await service.addProvider("openai", models, fakeKey);
    const previous = await service.listProviders();
    modelsRequest(replacement).reply(status, { error: replacement });

    const result = await service.updateApiKey("openai", replacement);
    expect(JSON.stringify(result).includes(replacement)).toBe(false);
    expect(result).toEqual({ ok: false, reason: "invalid-key" });
    expect(await service.listProviders()).toEqual(previous);
    modelsRequest(fakeKey).reply(200, {});
    await expect(validateConnectivity(endpoint, credentials)).resolves.toBe("valid");
    expect(agent.pendingInterceptors().length).toBe(0);
  });

  it("un fallo de red durante el alta no deja configuración ni credenciales", async () => {
    modelsRequest(fakeKey).replyWithError(new Error("fallo simulado " + fakeKey));
    const result = await service.addProvider("openai", models, fakeKey);
    expect(JSON.stringify(result).includes(fakeKey)).toBe(false);
    expect(result).toEqual({ ok: false, reason: "network" });
    expect(await service.listProviders()).toEqual([]);
    expect((await credentials.getApiKey("openai")) === undefined).toBe(true);
    expect(agent.pendingInterceptors().length).toBe(0);
  });

  it("vuelve a comprobar una clave guardada y marca el proveedor como inválido si el proveedor la rechaza", async () => {
    modelsRequest(fakeKey).reply(200, {});
    await service.addProvider("openai", models, fakeKey);
    modelsRequest(fakeKey).reply(401, { error: fakeKey });

    const result = await service.testConnection("openai");

    expect(result).toEqual({ ok: false, reason: "invalid-key" });
    expect(await service.listProviders()).toMatchObject([{ status: "invalid", maskedApiKey: "••••••••a1b2" }]);
    expect(agent.pendingInterceptors().length).toBe(0);
  });

  it("una edición inválida conserva la configuración y no genera tráfico", async () => {
    modelsRequest(fakeKey).reply(200, {});
    await service.addProvider("openai", models, fakeKey);
    const before = await service.listProviders();
    const transport = vi.spyOn(globalThis, "fetch");
    await expect(service.updateModels("openai", ["modelo-inexistente"])).rejects.toBeInstanceOf(ProviderValidationError);
    expect(await service.listProviders()).toEqual(before);
    expect(transport.mock.calls.length).toBe(0);
    expect(agent.pendingInterceptors().length).toBe(0);
  });
}

describe("Gestión y conectividad con proveedor simulado", () => {
  providerIntegrationCases(() => memoryCredentials().credentials);
});

describe("Gestión y conectividad con SecretStorageCredentialStore de HU09-T04", () => {
  providerIntegrationCases(createSecureCredentials);
});
