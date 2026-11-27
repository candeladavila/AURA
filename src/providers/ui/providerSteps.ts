import type { InputBox, QuickInputButton, QuickPick, QuickPickItem } from "vscode";
import { ProviderValidationError, type ConnectionResult } from "../providersService";

type QuickInputCommon = "title" | "step" | "totalSteps" | "placeholder" | "buttons" | "ignoreFocusOut"
  | "onDidAccept" | "onDidHide" | "onDidTriggerButton" | "show" | "hide" | "dispose";

/** Parte de `QuickPick` de VS Code que usan los flujos. */
export type QuickPickLike<T extends QuickPickItem> = Pick<QuickPick<T>,
  QuickInputCommon | "items" | "selectedItems" | "activeItems" | "canSelectMany">;

/** Parte de `InputBox` de VS Code que usan los flujos. */
export type InputBoxLike = Pick<InputBox,
  QuickInputCommon | "value" | "prompt" | "password" | "validationMessage" | "onDidChangeValue">;

/** Funciones de la interfaz de VS Code que usan los flujos de proveedores. */
export interface ProviderFlowUi {
  createQuickPick<T extends QuickPickItem>(): QuickPickLike<T>;
  createInputBox(): InputBoxLike;
  backButton: QuickInputButton;
  showInformationMessage(message: string): PromiseLike<unknown>;
  showErrorMessage(message: string, ...actions: string[]): PromiseLike<string | undefined>;
  withProgress<T>(title: string, task: () => Promise<T>): PromiseLike<T>;
}

export const back = Symbol("back");
export const cancelled = Symbol("cancelled");
export type StepResult<T> = T | typeof back | typeof cancelled;

/** Posición de un paso dentro de un flujo; sin ella, el paso va solo y sin botón Atrás. */
export interface StepPosition {
  step: number;
  totalSteps: number;
}

type FailureReason = Extract<ConnectionResult, { ok: false }>["reason"];

/** Mensaje que ve el usuario cuando falla la comprobación de conexión. */
export function connectionFailureMessage(name: string, reason: FailureReason): string {
  switch (reason) {
    case "invalid-key":
      return `${name} ha rechazado la API Key. Comprueba que es correcta y que sigue activa.`;
    case "network":
      return `No se pudo conectar con ${name}. Comprueba tu conexión a internet.`;
    case "timeout":
      return `${name} no ha respondido a tiempo. Inténtalo de nuevo más tarde.`;
    case "provider-error":
      return `${name} ha devuelto un error inesperado. Inténtalo de nuevo más tarde.`;
  }
}

export const retry = "Reintentar";

const reenterKey = "Volver a introducir la API Key";
const unexpectedError = "Se ha producido un error inesperado. Inténtalo de nuevo.";

/**
 * Mensaje que ve el usuario ante un error lanzado por el servicio. Nunca incluye el texto de un
 * error desconocido, que podría contener la clave (RNF-01). Los errores del almacén se reconocen
 * por el nombre que fija su contrato (ADR-007).
 */
function describeError(error: unknown): { message: string; action?: string } {
  if (error instanceof ProviderValidationError) return { message: error.message };
  let name: string | undefined;
  if (error instanceof Error) name = error.name;
  if (name === "InvalidApiKeyError") {
    return { message: "La API Key no es válida. Revísala e inténtalo de nuevo.", action: reenterKey };
  }
  if (name === "CredentialStoreUnavailableError") {
    return { message: "No se puede acceder al almacén seguro del sistema. La API Key no se ha guardado." };
  }
  return { message: unexpectedError };
}

/** Ejecuta un flujo e informa al usuario si el servicio lanza un error, sin registrarlo. */
export async function reportingErrors(ui: Pick<ProviderFlowUi, "showErrorMessage">, flow: () => Promise<void>): Promise<void> {
  try {
    await flow();
  } catch (error) {
    void ui.showErrorMessage(describeError(error).message);
  }
}

/** Muestra un componente y espera a que el usuario acepte, vuelva atrás o cancele. */
export function prompt<T>(
  input: Pick<InputBoxLike, "onDidAccept" | "onDidTriggerButton" | "onDidHide" | "show" | "hide" | "dispose">,
  backButton: QuickInputButton,
  onAccept: () => T | undefined,
): Promise<StepResult<T>> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: StepResult<T>) => {
      if (settled) return;
      settled = true;
      for (const listener of listeners) listener.dispose();
      input.hide();
      input.dispose();
      resolve(result);
    };
    const listeners = [
      input.onDidAccept(() => {
        const value = onAccept();
        if (value !== undefined) finish(value);
      }),
      input.onDidTriggerButton((button) => { if (button === backButton) finish(back); }),
      input.onDidHide(() => finish(cancelled)),
    ];
    input.show();
  });
}

function place(input: Pick<InputBoxLike, "step" | "totalSteps" | "buttons">, ui: ProviderFlowUi, position?: StepPosition) {
  if (!position) return;
  input.step = position.step;
  input.totalSteps = position.totalSteps;
  if (position.step > 1) input.buttons = [ui.backButton];
}

/** Pide una API Key en un campo oculto. Nunca rellena el campo con una clave anterior. */
export function askApiKey(ui: ProviderFlowUi, options: { title: string; prompt: string; position?: StepPosition }) {
  const input = ui.createInputBox();
  input.title = options.title;
  place(input, ui, options.position);
  input.password = true;
  input.ignoreFocusOut = true;
  input.value = "";
  input.prompt = options.prompt;
  input.onDidChangeValue(() => { input.validationMessage = undefined; });
  return prompt(input, ui.backButton, () => {
    if (!input.value.trim()) {
      input.validationMessage = "La API Key no puede estar vacía.";
      return undefined;
    }
    return input.value;
  });
}

/** Selección de modelos. Devuelve también lo marcado, para conservarlo si el usuario vuelve atrás. */
export async function pickModels(
  ui: ProviderFlowUi,
  options: { title: string; position: StepPosition; models: readonly string[]; selected: readonly string[] },
): Promise<{ result: StepResult<string[]>; marked: string[] }> {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = options.title;
  place(pick, ui, options.position);
  pick.canSelectMany = true;
  pick.placeholder = "Selecciona los modelos";
  pick.items = options.models.map((model) => ({ label: model }));
  pick.selectedItems = pick.items.filter((item) => options.selected.includes(item.label));
  const labels = () => pick.selectedItems.map((item) => item.label);
  const result = await prompt(pick, ui.backButton, () => {
    if (pick.selectedItems.length === 0) {
      pick.placeholder = "Selecciona al menos un modelo.";
      return undefined;
    }
    return labels();
  });
  return { result, marked: labels() };
}

/**
 * Comprueba la clave mientras guarda, mostrando el progreso. Si falla, informa del motivo y
 * devuelve `"retry"` cuando el usuario quiere volver a introducir la clave.
 */
export async function checkAndSave(
  ui: ProviderFlowUi,
  name: string,
  save: () => Promise<ConnectionResult>,
  onSaved: () => void,
): Promise<"saved" | "retry" | "stop"> {
  let result: ConnectionResult;
  try {
    result = await ui.withProgress(`Comprobando la conexión con ${name}…`, save);
  } catch (error) {
    const { message, action } = describeError(error);
    if (action === undefined) {
      void ui.showErrorMessage(message);
      return "stop";
    }
    return askToRetry(ui, message, action);
  }
  if (result.ok) {
    onSaved();
    return "saved";
  }
  let action = retry;
  if (result.reason === "invalid-key") action = reenterKey;
  return askToRetry(ui, connectionFailureMessage(name, result.reason), action);
}

async function askToRetry(ui: Pick<ProviderFlowUi, "showErrorMessage">, message: string, action: string): Promise<"retry" | "stop"> {
  if (await ui.showErrorMessage(message, action) === action) return "retry";
  return "stop";
}
