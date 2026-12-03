import type * as vscode from "vscode";
import type { Account, AccountClient, NewAccount } from "./accountClient";

export type AccountApi = Pick<AccountClient, "register" | "login" | "logout" | "me">;
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

/** Sesión de la cuenta en la extensión: el token solo vive cifrado en SecretStorage (ADR-004). */
export class AccountSession {
  constructor(_options: { api: AccountApi; secrets: SecretStorageLike; now?: () => Date }) {}

  async register(_account: NewAccount): Promise<Account> {
    throw new Error("No implementado");
  }

  async login(_email: string, _password: string): Promise<void> {
    throw new Error("No implementado");
  }

  async logout(): Promise<void> {
    throw new Error("No implementado");
  }

  /** Token de la sesión si sigue vigente; si caducó, la sesión se borra. */
  async currentToken(): Promise<string | undefined> {
    throw new Error("No implementado");
  }
}
