import type * as vscode from "vscode";
import { AccountClient } from "./accountClient";
import { createAccount, logIn, logOut, type AccountUi } from "./accountCommands";
import { AccountSession, type SecretStorageLike } from "./accountSession";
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
 * Registra AURA: Crear cuenta, Iniciar sesión y Cerrar sesión. La dirección del backend se lee de la
 * configuración en cada comando, para aplicar los cambios sin recargar.
 */
export function registerAccountCommands(vscodeApi: typeof vscode, secrets: SecretStorageLike): vscode.Disposable[] {
  const ui: AccountUi = {
    input: (options) => vscodeApi.window.showInputBox({ ...options, ignoreFocusOut: true }),
    info: (message) => void vscodeApi.window.showInformationMessage(message),
    error: (message) => void vscodeApi.window.showErrorMessage(message),
  };

  /** Sesión con la configuración actual, o undefined si la configuración no es válida (ya avisado). */
  function currentSession(): AccountSession | undefined {
    const config = vscodeApi.workspace.getConfiguration("aura.accounts");
    try {
      const client = new AccountClient(config.get<string>("url", DEFAULT_URL), selectTransport(vscodeApi.workspace.getConfiguration("http")));
      return new AccountSession({ api: client, secrets, origin: client.origin });
    } catch (error) {
      // Mensaje fijo del cliente: la dirección debe usar HTTPS.
      ui.error((error as Error).message);
      return undefined;
    }
  }

  const withSession = (command: typeof createAccount) => async () => {
    const session = currentSession();
    if (session) await command(session, ui);
  };

  return [
    vscodeApi.commands.registerCommand("aura.account.create", withSession(createAccount)),
    vscodeApi.commands.registerCommand("aura.account.login", withSession(logIn)),
    vscodeApi.commands.registerCommand("aura.account.logout", withSession(logOut)),
  ];
}
