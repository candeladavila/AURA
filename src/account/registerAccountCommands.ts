import type * as vscode from "vscode";
import { AccountClient } from "./accountClient";
import { createAccount, deleteAccount, logIn, logOut, recoverPassword, type AccountUi } from "./accountCommands";
import { AccountSession, type SecretStorageLike } from "./accountSession";
import { deleteLocalAccountData, pendingLocalDeletion, type LocalAccountData, type StateLike } from "./localAccountData";
import { runEditAccount } from "./editAccountFlow";
import { selectTransport } from "./selectTransport";

const DEFAULT_URL = "https://localhost:8443";

/** Comprueba la sesión vigente sin exponer el token a la vista. */
export async function isAccountSignedIn(vscodeApi: typeof vscode, secrets: SecretStorageLike): Promise<boolean> {
  try {
    const config = vscodeApi.workspace.getConfiguration("aura.accounts");
    const client = new AccountClient(config.get<string>("url", DEFAULT_URL), selectTransport(vscodeApi.workspace.getConfiguration("http")));
    const session = new AccountSession({ api: client, secrets, origin: client.origin });
    return (await session.currentToken()) !== undefined;
  } catch {
    return false;
  }
}

/**
 * Registra AURA: Crear cuenta, Iniciar sesión, Cerrar sesión, Modificar cuenta, Eliminar cuenta y Recuperar
 * contraseña. La dirección del backend se lee de la configuración en cada comando, para aplicar los cambios sin recargar.
 */
export function registerAccountCommands(
  vscodeApi: typeof vscode,
  secrets: SecretStorageLike,
  localData: LocalAccountData,
  state: StateLike,
): vscode.Disposable[] {
  const ui: AccountUi = {
    input: (options) => vscodeApi.window.showInputBox({ ...options, ignoreFocusOut: true }),
    confirm: async (message, action) =>
      (await vscodeApi.window.showWarningMessage(message, { modal: true }, action)) === action,
    errorWithAction: async (message, action) => (await vscodeApi.window.showErrorMessage(message, action)) === action,
    info: (message) => void vscodeApi.window.showInformationMessage(message),
    error: (message) => void vscodeApi.window.showErrorMessage(message),
  };

  /** Cliente y sesión con la configuración actual, o undefined si la configuración no es válida (ya avisado). */
  function currentAccount(): { client: AccountClient; session: AccountSession } | undefined {
    const config = vscodeApi.workspace.getConfiguration("aura.accounts");
    try {
      const client = new AccountClient(config.get<string>("url", DEFAULT_URL), selectTransport(vscodeApi.workspace.getConfiguration("http")));
      return { client, session: new AccountSession({ api: client, secrets, origin: client.origin }) };
    } catch (error) {
      // Mensaje fijo del cliente: la dirección debe usar HTTPS.
      ui.error((error as Error).message);
      return undefined;
    }
  }

  const withSession = (command: (session: AccountSession, ui: AccountUi) => Promise<void>) => async () => {
    const session = currentAccount()?.session;
    if (session) await command(session, ui);
  };

  /** AURA: Eliminar cuenta (HU06). La limpieza local incluye la sesión, por si no se pudo borrar al confirmar la baja. */
  const removeAccount = async () => {
    const session = currentAccount()?.session;
    if (!session) return;
    const deleteLocalData = async () => {
      await session.forget();
      await deleteLocalAccountData(localData);
    };
    await deleteAccount(session, ui, deleteLocalData, pendingLocalDeletion(state));
  };

  /** AURA: Modificar cuenta (HU08), con los componentes nativos de VS Code (ADR-008). */
  const editAccount = async () => {
    const account = currentAccount();
    if (!account) return;
    await runEditAccount({
      currentToken: () => account.session.currentToken(),
      me: (token) => account.client.me(token),
      updateProfile: (token, changes) => account.client.updateProfile(token, changes),
      changePassword: (token, current, next) => account.client.changePassword(token, current, next),
      logIn: () => vscodeApi.commands.executeCommand("aura.account.login"),
      ui: {
        createQuickPick: () => vscodeApi.window.createQuickPick(),
        createInputBox: () => vscodeApi.window.createInputBox(),
        backButton: vscodeApi.QuickInputButtons.Back,
        showInformationMessage: (message) => vscodeApi.window.showInformationMessage(message),
        showWarningMessage: (message, options, ...items) => vscodeApi.window.showWarningMessage(message, options, ...items),
        showErrorMessage: (message, ...actions) => vscodeApi.window.showErrorMessage(message, ...actions),
        withProgress: (title, task) => vscodeApi.window.withProgress({ location: vscodeApi.ProgressLocation.Notification, title }, task),
      },
    });
  };

  return [
    vscodeApi.commands.registerCommand("aura.account.create", withSession(createAccount)),
    vscodeApi.commands.registerCommand("aura.account.login", withSession(logIn)),
    vscodeApi.commands.registerCommand("aura.account.logout", withSession(logOut)),
    vscodeApi.commands.registerCommand("aura.account.edit", editAccount),
    vscodeApi.commands.registerCommand("aura.account.delete", removeAccount),
    vscodeApi.commands.registerCommand("aura.account.recoverPassword", withSession(recoverPassword)),
  ];
}
