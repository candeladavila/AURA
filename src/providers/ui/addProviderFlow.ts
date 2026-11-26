import type { InputBox, QuickInputButton, QuickPick, QuickPickItem } from "vscode";
import type { CatalogEntry, ConnectionResult, ProvidersService } from "../providersService";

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

export interface AddProviderDeps {
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "addProvider">;
  ui: ProviderFlowUi;
  /** Proveedores cuya conexión se puede comprobar; solo esos se ofrecen en el alta. */
  checkableProviders: readonly string[];
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

export const back = Symbol("back");
export const cancelled = Symbol("cancelled");
export type StepResult<T> = T | typeof back | typeof cancelled;

interface ProviderPick extends QuickPickItem { provider: CatalogEntry }

export const reenterKey = "Volver a introducir la API Key";
const retry = "Reintentar";

export function failureMessage(name: string, reason: Extract<ConnectionResult, { ok: false }>["reason"]): [string, string] {
  switch (reason) {
    case "invalid-key":
      return [`${name} ha rechazado la API Key. Comprueba que es correcta y que sigue activa.`, reenterKey];
    case "network":
      return [`No se pudo conectar con ${name}. Comprueba tu conexión a internet.`, retry];
    case "timeout":
      return [`${name} no ha respondido a tiempo. Inténtalo de nuevo más tarde.`, retry];
    case "provider-error":
      return [`${name} ha devuelto un error inesperado. Inténtalo de nuevo más tarde.`, retry];
  }
}

/** Alta de un proveedor en tres pasos: proveedor, modelos y API Key. */
export async function runAddProvider(deps: AddProviderDeps): Promise<void> {
  const configured = new Set((await deps.service.listProviders()).map((provider) => provider.id));
  const available = (await deps.service.listCatalog())
    .filter((entry) => deps.checkableProviders.includes(entry.id) && !configured.has(entry.id));
  if (available.length === 0) {
    void deps.ui.showInformationMessage("Ya están configurados todos los proveedores disponibles.");
    return;
  }

  let provider: CatalogEntry | undefined;
  let models: string[] | undefined;
  let step = 1;
  for (;;) {
    if (step === 1) {
      const chosen = await pickProvider(deps.ui, available, provider);
      if (chosen === cancelled || chosen === back) return;
      if (chosen.id !== provider?.id) models = undefined;
      provider = chosen;
      step = 2;
    } else if (step === 2) {
      const chosen = await pickModels(deps.ui, provider!, models);
      if (chosen === cancelled) return;
      if (chosen === back) { step = 1; continue; }
      models = chosen;
      step = 3;
    } else {
      const apiKey = await askApiKey(deps.ui, provider!);
      if (apiKey === cancelled) return;
      if (apiKey === back) { step = 2; continue; }
      const name = provider!.name;
      const result = await deps.ui.withProgress(
        `Comprobando la conexión con ${name}…`,
        () => deps.service.addProvider(provider!.id, models!, apiKey),
      );
      if (result.ok) {
        deps.onChanged();
        void deps.ui.showInformationMessage(`${name} se ha añadido y la conexión es correcta.`);
        return;
      }
      const [message, action] = failureMessage(name, result.reason);
      if (await deps.ui.showErrorMessage(message, action) !== action) return;
    }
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

function pickProvider(ui: ProviderFlowUi, available: CatalogEntry[], previous: CatalogEntry | undefined) {
  const pick = ui.createQuickPick<ProviderPick>();
  pick.title = "Añadir proveedor";
  pick.step = 1;
  pick.totalSteps = 3;
  pick.placeholder = "Elige un proveedor";
  pick.items = available.map((provider) => ({ label: provider.name, provider }));
  pick.activeItems = pick.items.filter((item) => item.provider.id === previous?.id);
  return prompt(pick, ui.backButton, () => (pick.selectedItems[0] ?? pick.activeItems[0])?.provider);
}

function pickModels(ui: ProviderFlowUi, provider: CatalogEntry, previous: string[] | undefined) {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = `Añadir ${provider.name}`;
  pick.step = 2;
  pick.totalSteps = 3;
  pick.canSelectMany = true;
  pick.placeholder = "Selecciona los modelos";
  pick.buttons = [ui.backButton];
  pick.items = provider.models.map((model) => ({ label: model }));
  const selected = previous ?? provider.models;
  pick.selectedItems = pick.items.filter((item) => selected.includes(item.label));
  return prompt(pick, ui.backButton, () => {
    if (pick.selectedItems.length === 0) {
      pick.placeholder = "Selecciona al menos un modelo.";
      return undefined;
    }
    return pick.selectedItems.map((item) => item.label);
  });
}

function askApiKey(ui: ProviderFlowUi, provider: CatalogEntry) {
  const input = ui.createInputBox();
  input.title = `Añadir ${provider.name}`;
  input.step = 3;
  input.totalSteps = 3;
  input.password = true;
  input.ignoreFocusOut = true;
  input.value = "";
  input.prompt = `Pega la API Key de ${provider.name}. Se guardará cifrada en el almacén seguro del sistema.`;
  input.buttons = [ui.backButton];
  input.onDidChangeValue(() => { input.validationMessage = undefined; });
  return prompt(input, ui.backButton, () => {
    if (!input.value.trim()) {
      input.validationMessage = "La API Key no puede estar vacía.";
      return undefined;
    }
    return input.value;
  });
}
