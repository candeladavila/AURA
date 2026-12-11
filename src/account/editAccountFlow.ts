import type { QuickPickItem } from "vscode";
import type { QuickPickLike } from "../providers/ui/providerSteps";
import type { Account } from "./accountClient";

/** Funciones de la interfaz de VS Code que usa el formulario de la cuenta. */
export interface EditAccountUi {
  createQuickPick<T extends QuickPickItem>(): QuickPickLike<T>;
  showErrorMessage(message: string, ...actions: string[]): PromiseLike<string | undefined>;
  withProgress<T>(title: string, task: () => Promise<T>): PromiseLike<T>;
}

/** Lo que necesita el formulario: la sesión, la API de cuentas, la interfaz y cómo abrir el inicio de sesión. */
export interface EditAccountDeps {
  currentToken(): Promise<string | undefined>;
  me(token: string): Promise<Account>;
  logIn(): unknown;
  ui: EditAccountUi;
}

/** AURA: Modificar cuenta (docs/ui/hu08-modificacion-cuenta.md). */
export async function runEditAccount(_deps: EditAccountDeps): Promise<void> {}
