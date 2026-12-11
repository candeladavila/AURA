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

const logInAction = "Iniciar sesión";

/** Muestra un error del formulario con el botón Iniciar sesión y lo abre si el usuario lo pulsa. */
async function askToLogIn(deps: EditAccountDeps, message: string): Promise<void> {
  if (await deps.ui.showErrorMessage(message, logInAction) === logInAction) deps.logIn();
}

/** AURA: Modificar cuenta (docs/ui/hu08-modificacion-cuenta.md). */
export async function runEditAccount(deps: EditAccountDeps): Promise<void> {
  const token = await deps.currentToken();
  if (!token) {
    await askToLogIn(deps, "Inicia sesión para modificar tu cuenta.");
    return;
  }
}
