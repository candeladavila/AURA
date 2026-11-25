import type { Memento } from "vscode";
import { expect, it, vi } from "vitest";
import { ProviderValidationError, ProvidersService, type ConnectionResult } from "./providersService";

const models = ["gpt-4.1", "gpt-4.1-mini"];
const fakeKey = "clave-ficticia-de-pruebas-a1b2";
const replacement = "otra-clave-totalmente-ficticia-c3d4";

function setup() {
  const keys = new Map<string, string>();
  const values = new Map<string, unknown>();
  const state = {
    get<T>(key: string, fallback?: T): T | undefined {
      return (values.get(key) as T | undefined) ?? fallback;
    },
    update: vi.fn(async (key: string, value: unknown) => { values.set(key, structuredClone(value)); }),
  } as Pick<Memento, "get" | "update">;
  const credentials = {
    getApiKey: vi.fn(async (id: string) => keys.get(id)),
    getMaskedApiKey: vi.fn(async (id: string) => keys.has(id) ? "••••••••" + keys.get(id)!.slice(-4) : undefined),
    saveApiKey: vi.fn(async (id: string, key: string) => { keys.set(id, key); }),
    deleteApiKey: vi.fn(async (id: string) => { keys.delete(id); }),
  };
  const check = vi.fn(async (_id: string, _key: string): Promise<ConnectionResult> => ({ ok: true }));
  return { state, credentials, check, keys, service: new ProvidersService(state, credentials, check) };
}

it("persiste altas, ediciones y bajas entre instancias y solo muestra claves enmascaradas", async () => {
  const { service, state, credentials, check } = setup();
  expect((await service.listCatalog()).map(({ id }) => id)).toEqual(["openai", "anthropic", "gemini"]);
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
