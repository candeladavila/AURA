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

/** Datos de la lista, con su valor actual como descripción. */
function accountItems(account: Account): QuickPickItem[] {
  return [
    { label: "Nombre", description: account.firstName },
    { label: "Apellidos", description: account.lastName },
    { label: "Correo electrónico", description: account.email },
  ];
}

/** Muestra la lista de la cuenta hasta que el usuario la cierra. */
function showAccount(ui: EditAccountUi, account: Account): Promise<void> {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = "Modificar cuenta de AURA";
  pick.ignoreFocusOut = true;
  pick.items = accountItems(account);
  return new Promise((resolve) => {
    const hidden = pick.onDidHide(() => {
      hidden.dispose();
      pick.dispose();
      resolve();
    });
    pick.show();
  });
}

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
  const account = await deps.ui.withProgress("Cargando tu cuenta…", () => deps.me(token));
  await showAccount(deps.ui, account);
}
