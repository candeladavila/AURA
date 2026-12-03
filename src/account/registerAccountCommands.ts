import { readFileSync } from "node:fs";
import type * as vscode from "vscode";
import { AccountClient } from "./accountClient";
import { createAccount, logIn, logOut, type AccountUi } from "./accountCommands";
import { AccountSession, type SecretStorageLike } from "./accountSession";
import { httpsTransport } from "./httpsTransport";

const DEFAULT_URL = "https://localhost:8443";

/**
 * Registra AURA: Crear cuenta, Iniciar sesión y Cerrar sesión. La dirección del backend y el CA
 * opcional se leen de la configuración en cada comando, para aplicar los cambios sin recargar.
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
    const caPath = config.get<string>("caCertificatePath", "");
    let ca: string | undefined;
    try {
      ca = caPath ? readFileSync(caPath, "utf8") : undefined;
    } catch {
      ui.error("No se pudo leer el certificado indicado en aura.accounts.caCertificatePath.");
      return undefined;
    }
    try {
      const client = new AccountClient(config.get<string>("url", DEFAULT_URL), httpsTransport(ca ? { ca } : {}));
      return new AccountSession({ api: client, secrets });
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
