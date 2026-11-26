import type { InputBox, QuickInputButton, QuickPick, QuickPickItem } from "vscode";
import type { ProvidersService } from "../providersService";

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

export async function runAddProvider(_deps: AddProviderDeps): Promise<void> {}
