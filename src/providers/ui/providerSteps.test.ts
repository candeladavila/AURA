import { describe, expect, it, vi } from "vitest";
import { ProviderValidationError, type ConnectionResult } from "../providersService";
import { checkAndSave, type ProviderFlowUi } from "./providerSteps";

const fakeKey = "sk-test-FAKE-000000000000a1b2";

/** Error con el nombre que fija el contrato del almacén de credenciales (ADR-007). */
function storeError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

function setup(action?: string) {
  const ui = {
    showErrorMessage: vi.fn(async (_message: string, ..._actions: string[]) => action),
    withProgress: vi.fn(<T>(_title: string, task: () => Promise<T>) => task()),
  };
  const onSaved = vi.fn();
  return { ui, onSaved, deps: ui as unknown as ProviderFlowUi };
}

function failingSave(error: Error) {
  return async (): Promise<ConnectionResult> => { throw error; };
}

describe("errores al guardar una clave", () => {
  it("si el almacén rechaza la clave, lo explica y permite volver a introducirla", async () => {
    const { deps, ui, onSaved } = setup("Volver a introducir la API Key");

    const outcome = await checkAndSave(deps, "OpenAI", failingSave(storeError("InvalidApiKeyError", "La API Key no puede estar vacía.")), onSaved);

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "La API Key no es válida. Revísala e inténtalo de nuevo.",
      "Volver a introducir la API Key",
    );
    expect(outcome).toBe("retry");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("si el almacén seguro no está disponible, avisa de que la clave no se ha guardado", async () => {
    const { deps, ui, onSaved } = setup();

    const outcome = await checkAndSave(
      deps, "OpenAI", failingSave(storeError("CredentialStoreUnavailableError", "No se puede acceder al almacén seguro del sistema.")), onSaved,
    );

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "No se puede acceder al almacén seguro del sistema. La API Key no se ha guardado.",
    );
    expect(outcome).toBe("stop");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("muestra el mensaje fijo de un error de validación del servicio", async () => {
    const { deps, ui } = setup();

    const outcome = await checkAndSave(deps, "OpenAI", failingSave(new ProviderValidationError("El proveedor ya está configurado.")), vi.fn());

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("El proveedor ya está configurado.");
    expect(outcome).toBe("stop");
  });

  it("ante cualquier otro error muestra un mensaje genérico sin el detalle del error", async () => {
    const { deps, ui } = setup();

    const outcome = await checkAndSave(deps, "OpenAI", failingSave(new Error(`fallo con ${fakeKey}`)), vi.fn());

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("Se ha producido un error inesperado. Inténtalo de nuevo.");
    expect(outcome).toBe("stop");
  });

  it("no escribe en la consola ni en los mensajes la clave que pueda contener el error", async () => {
    const methods = ["log", "error", "warn", "info", "debug"] as const;
    const spies = methods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
    const { deps, ui } = setup();
    try {
      await checkAndSave(deps, "OpenAI", failingSave(storeError("CredentialStoreUnavailableError", fakeKey)), vi.fn());
      await checkAndSave(deps, "OpenAI", failingSave(new Error(fakeKey)), vi.fn());

      expect(ui.showErrorMessage).toHaveBeenCalledTimes(2);
      const outputs = JSON.stringify([...spies.map((spy) => spy.mock.calls), ui.showErrorMessage.mock.calls]);
      expect(outputs).not.toContain(fakeKey);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
