import { describe, expect, it, vi } from "vitest";
import type { ProviderView } from "../providersService";
import { runDeleteProvider, type DeleteProviderDeps } from "./deleteProviderFlow";

const fakeKey = "sk-test-FAKE-000000000000a1b2";

const openai: ProviderView = {
  id: "openai",
  name: "OpenAI",
  models: ["gpt-4.1"],
  status: "valid",
  maskedApiKey: "••••••••a1b2",
};

function setup(options: { confirm?: string; deleteError?: Error } = {}) {
  const service = {
    listProviders: vi.fn(async () => [openai]),
    deleteProvider: vi.fn(async (_id: string) => {
      if (options.deleteError) throw options.deleteError;
    }),
  };
  const ui = {
    showWarningMessage: vi.fn(async (_message: string, _options: { modal: true; detail: string }, ..._items: string[]) => options.confirm),
    showInformationMessage: vi.fn(async (_message: string) => undefined),
    showErrorMessage: vi.fn(async (_message: string) => undefined),
    withProgress: vi.fn((_title: string, task: () => Promise<unknown>) => task()),
  };
  const onChanged = vi.fn();
  const deps = { service, ui, onChanged } as unknown as DeleteProviderDeps;
  return { deps, service, ui, onChanged };
}

describe("eliminación de proveedor", () => {
  it("pide confirmación en un diálogo modal antes de borrar", async () => {
    const { deps, ui } = setup();

    await runDeleteProvider(deps, "openai");

    expect(ui.showWarningMessage).toHaveBeenCalledExactlyOnceWith(
      "¿Eliminar OpenAI?",
      { modal: true, detail: "Se borrará su configuración y su API Key de este equipo. Esta acción no se puede deshacer." },
      "Eliminar",
    );
  });

  it("si el usuario cancela, no borra nada ni muestra mensajes", async () => {
    const { deps, service, ui, onChanged } = setup();

    await runDeleteProvider(deps, "openai");

    expect(ui.showWarningMessage).toHaveBeenCalledOnce();
    expect(service.deleteProvider).not.toHaveBeenCalled();
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(ui.showErrorMessage).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("si el usuario confirma, borra el proveedor mostrando el progreso y lo comunica", async () => {
    const { deps, service, ui, onChanged } = setup({ confirm: "Eliminar" });

    await runDeleteProvider(deps, "openai");

    expect(ui.withProgress).toHaveBeenCalledWith("Eliminando OpenAI…", expect.any(Function));
    expect(service.deleteProvider).toHaveBeenCalledExactlyOnceWith("openai");
    expect(ui.withProgress.mock.invocationCallOrder[0]).toBeLessThan(service.deleteProvider.mock.invocationCallOrder[0]!);
    expect(onChanged).toHaveBeenCalledOnce();
    expect(ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("Se ha eliminado OpenAI.");
  });

  it("si el borrado falla, informa con un mensaje fijo y no refresca la lista", async () => {
    const { deps, ui, onChanged } = setup({ confirm: "Eliminar", deleteError: new Error("fallo del almacén") });

    await expect(runDeleteProvider(deps, "openai")).resolves.toBeUndefined();

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("No se pudo eliminar OpenAI. Inténtalo de nuevo.");
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("no muestra ni escribe en la consola el error del borrado, que podría contener datos sensibles", async () => {
    const methods = ["log", "error", "warn", "info", "debug"] as const;
    const spies = methods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
    const { deps, ui } = setup({ confirm: "Eliminar", deleteError: new Error(fakeKey) });
    try {
      await runDeleteProvider(deps, "openai");

      const outputs = JSON.stringify([...spies.map((spy) => spy.mock.calls), ui.showErrorMessage.mock.calls]);
      expect(ui.showErrorMessage).toHaveBeenCalledOnce();
      expect(outputs).not.toContain(fakeKey);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("no hace nada si el proveedor ya no está configurado", async () => {
    const { deps, service, ui } = setup({ confirm: "Eliminar" });

    await runDeleteProvider(deps, "gemini");

    expect(ui.showWarningMessage).not.toHaveBeenCalled();
    expect(service.deleteProvider).not.toHaveBeenCalled();
  });
});
