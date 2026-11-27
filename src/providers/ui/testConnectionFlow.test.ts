import { describe, expect, it, vi } from "vitest";
import { ProviderValidationError, type ConnectionResult, type ProviderView } from "../providersService";
import { runTestConnection, type TestConnectionDeps } from "./testConnectionFlow";

const openai: ProviderView = {
  id: "openai",
  name: "OpenAI",
  models: ["gpt-4.1"],
  status: "valid",
  maskedApiKey: "••••••••a1b2",
};

function setup(options: { results?: ConnectionResult[]; errorAction?: string } = {}) {
  const results = [...(options.results ?? [{ ok: true }])];
  const service = {
    listProviders: vi.fn(async () => [openai]),
    testConnection: vi.fn(async (_id: string): Promise<ConnectionResult> => results.shift() ?? { ok: true }),
  };
  const ui = {
    showInformationMessage: vi.fn(async (_message: string) => undefined),
    showErrorMessage: vi.fn(async (_message: string, ..._actions: string[]) => options.errorAction),
    withProgress: vi.fn(<T>(_title: string, task: () => Promise<T>) => task()),
  };
  const onChanged = vi.fn();
  const editApiKey = vi.fn(async (_id: string) => undefined);
  const deps = { service, ui, onChanged, editApiKey } as unknown as TestConnectionDeps;
  return { deps, service, ui, onChanged, editApiKey };
}

describe("probar la conexión de un proveedor guardado", () => {
  it("comprueba la conexión mostrando el progreso, refresca la lista y comunica el éxito", async () => {
    const { deps, service, ui, onChanged } = setup();

    await runTestConnection(deps, "openai");

    expect(ui.withProgress).toHaveBeenCalledWith("Comprobando la conexión con OpenAI…", expect.any(Function));
    expect(service.testConnection).toHaveBeenCalledExactlyOnceWith("openai");
    expect(onChanged).toHaveBeenCalledOnce();
    expect(ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("La conexión con OpenAI es correcta.");
  });

  it("si el proveedor rechaza la clave, refresca la lista y ofrece editarla", async () => {
    const { deps, ui, onChanged, editApiKey } = setup({
      results: [{ ok: false, reason: "invalid-key" }],
      errorAction: "Editar API Key",
    });

    await runTestConnection(deps, "openai");

    expect(onChanged).toHaveBeenCalledOnce();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "OpenAI ha rechazado la API Key. Comprueba que es correcta y que sigue activa.",
      "Editar API Key",
    );
    expect(editApiKey).toHaveBeenCalledExactlyOnceWith("openai");
  });

  it("si el usuario no quiere editar la clave rechazada, termina sin editarla", async () => {
    const { deps, ui, editApiKey } = setup({ results: [{ ok: false, reason: "invalid-key" }] });

    await runTestConnection(deps, "openai");

    expect(ui.showErrorMessage).toHaveBeenCalledOnce();
    expect(editApiKey).not.toHaveBeenCalled();
  });

  it.each([
    ["network", "No se pudo conectar con OpenAI. Comprueba tu conexión a internet."],
    ["timeout", "OpenAI no ha respondido a tiempo. Inténtalo de nuevo más tarde."],
    ["provider-error", "OpenAI ha devuelto un error inesperado. Inténtalo de nuevo más tarde."],
  ] as const)("si falla por %s, informa del motivo y permite reintentar", async (reason, message) => {
    const { deps, service, ui } = setup({ results: [{ ok: false, reason }, { ok: true }], errorAction: "Reintentar" });

    await runTestConnection(deps, "openai");

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message, "Reintentar");
    expect(service.testConnection).toHaveBeenCalledTimes(2);
    expect(ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("La conexión con OpenAI es correcta.");
  });

  it("si el usuario no reintenta, termina tras el primer fallo", async () => {
    const { deps, service } = setup({ results: [{ ok: false, reason: "network" }] });

    await runTestConnection(deps, "openai");

    expect(service.testConnection).toHaveBeenCalledOnce();
  });

  it("si el servicio rechaza la comprobación, muestra su mensaje y no refresca la lista", async () => {
    const { deps, service, ui, onChanged } = setup();
    service.testConnection.mockRejectedValueOnce(new ProviderValidationError("El proveedor no tiene API Key."));

    await expect(runTestConnection(deps, "openai")).resolves.toBeUndefined();

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("El proveedor no tiene API Key.");
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("no hace nada si el proveedor ya no está configurado", async () => {
    const { deps, service, ui } = setup();

    await runTestConnection(deps, "gemini");

    expect(service.testConnection).not.toHaveBeenCalled();
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
  });
});
