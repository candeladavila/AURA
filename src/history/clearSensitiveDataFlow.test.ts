import { describe, expect, it, vi } from "vitest";
import { runClearSensitiveData, type ClearSensitiveDataDeps } from "./clearSensitiveDataFlow";

const question = "¿Borrar los datos sensibles guardados de «Revisar el despliegue»?";
const detail = "Los datos sensibles de este chat ya no se podrán mostrar con su valor real. "
  + "El chat y su historial se conservan. Esta acción no se puede deshacer.";

function setup(options: { answer?: string; clearMapping?: () => Promise<void> } = {}) {
  const deps = {
    chats: {
      listChats: () => [{ id: "chat-1", title: "Revisar el despliegue" }],
      clearMapping: vi.fn(options.clearMapping ?? (async () => undefined)),
    },
    ui: {
      showWarningMessage: vi.fn(async (_message: string, _options: { modal: true; detail: string }, ..._items: string[]) => options.answer),
      showInformationMessage: vi.fn(async (_message: string) => undefined),
      showErrorMessage: vi.fn(async (_message: string) => undefined),
    },
    withProgress: vi.fn(<T>(task: () => Promise<T>) => task()),
  };
  return { deps, flowDeps: deps as ClearSensitiveDataDeps };
}

describe("borrar los datos sensibles guardados de un chat (HU11-T03, ADR-005, RNF-13)", () => {
  it("pide confirmación en un diálogo modal con el título del chat", async () => {
    const { deps, flowDeps } = setup();

    await runClearSensitiveData(flowDeps, "chat-1");

    expect(deps.ui.showWarningMessage).toHaveBeenCalledExactlyOnceWith(question, { modal: true, detail }, "Borrar");
  });

  it("si el usuario no confirma, no borra nada", async () => {
    const { deps, flowDeps } = setup({ answer: undefined });

    await runClearSensitiveData(flowDeps, "chat-1");

    expect(deps.chats.clearMapping).not.toHaveBeenCalled();
    expect(deps.ui.showInformationMessage).not.toHaveBeenCalled();
  });

  it("al confirmar, borra al momento el mapeo de ese chat y lo confirma", async () => {
    const { deps, flowDeps } = setup({ answer: "Borrar" });

    await runClearSensitiveData(flowDeps, "chat-1");

    expect(deps.withProgress).toHaveBeenCalledOnce();
    expect(deps.chats.clearMapping).toHaveBeenCalledExactlyOnceWith("chat-1");
    expect(deps.ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("Se han borrado los datos sensibles guardados de este chat.");
  });

  it("si el borrado falla, lo indica sin mostrar el error", async () => {
    const { deps, flowDeps } = setup({ answer: "Borrar", clearMapping: async () => { throw new Error("detalle interno"); } });

    await runClearSensitiveData(flowDeps, "chat-1");

    expect(deps.ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("No se pudieron borrar los datos sensibles guardados. Inténtalo de nuevo.");
    expect(deps.ui.showInformationMessage).not.toHaveBeenCalled();
  });

  it("si el chat ya no existe, no pregunta ni borra nada", async () => {
    const { deps, flowDeps } = setup({ answer: "Borrar" });

    await runClearSensitiveData(flowDeps, "chat-eliminado");

    expect(deps.ui.showWarningMessage).not.toHaveBeenCalled();
    expect(deps.chats.clearMapping).not.toHaveBeenCalled();
  });
});
