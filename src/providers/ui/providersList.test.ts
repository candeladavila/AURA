import { describe, expect, it, vi } from "vitest";
import type { ProviderView } from "../providersService";
import { ProvidersList, type ProvidersListDeps } from "./providersList";

const fakeKey = "sk-test-FAKE-000000000000a1b2";

const openai: ProviderView = {
  id: "openai",
  name: "OpenAI",
  models: ["gpt-4.1"],
  status: "valid",
  maskedApiKey: "••••••••a1b2",
};

function setup(listProviders: () => Promise<ProviderView[]>) {
  const context = new Map<string, boolean>();
  const deps = {
    service: { listProviders: vi.fn(listProviders) },
    setContext: vi.fn(async (key: string, value: boolean) => { context.set(key, value); }),
    withProgress: vi.fn((task: () => Promise<unknown>) => task()),
  };
  const list = new ProvidersList({ ...deps, withProgress: deps.withProgress as ProvidersListDeps["withProgress"] });
  return { deps, context, list };
}

describe("estados de la lista de proveedores", () => {
  it("muestra los proveedores configurados y desactiva los estados vacío y de error", async () => {
    const { list, context } = setup(async () => [openai]);

    const items = await list.load();

    expect(items.map(({ id, description }) => ({ id, description }))).toEqual([
      { id: "openai", description: "••••••••a1b2" },
    ]);
    expect(context.get("aura.providers.empty")).toBe(false);
    expect(context.get("aura.providers.loadError")).toBe(false);
  });

  it("activa el estado vacío cuando no hay proveedores", async () => {
    const { list, context } = setup(async () => []);

    expect(await list.load()).toEqual([]);
    expect(context.get("aura.providers.empty")).toBe(true);
    expect(context.get("aura.providers.loadError")).toBe(false);
  });

  it("carga los proveedores mostrando el progreso de la vista", async () => {
    const { list, deps } = setup(async () => [openai]);

    await list.load();

    expect(deps.withProgress).toHaveBeenCalledOnce();
    expect(deps.service.listProviders).toHaveBeenCalledOnce();
    expect(deps.withProgress.mock.invocationCallOrder[0]).toBeLessThan(
      deps.service.listProviders.mock.invocationCallOrder[0]!,
    );
  });

  it("activa el estado de error sin lanzar la excepción cuando falla la carga", async () => {
    const { list, context } = setup(async () => { throw new Error("fallo al leer"); });

    await expect(list.load()).resolves.toEqual([]);
    expect(context.get("aura.providers.loadError")).toBe(true);
    expect(context.get("aura.providers.empty")).toBe(false);
  });

  it("no escribe en la consola el error de carga, que podría contener datos sensibles", async () => {
    const methods = ["log", "error", "warn", "info", "debug"] as const;
    const spies = methods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
    const { list, deps } = setup(async () => { throw new Error(fakeKey); });
    try {
      await list.load();

      const outputs = JSON.stringify([...spies.map((spy) => spy.mock.calls), deps.setContext.mock.calls]);
      expect(outputs).not.toContain(fakeKey);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("al reintentar con éxito sale del estado de error", async () => {
    const { list, deps, context } = setup(async () => { throw new Error("fallo al leer"); });
    await list.load();
    deps.service.listProviders.mockResolvedValueOnce([openai]);

    const items = await list.load();

    expect(items).toHaveLength(1);
    expect(context.get("aura.providers.loadError")).toBe(false);
    expect(context.get("aura.providers.empty")).toBe(false);
  });
});
