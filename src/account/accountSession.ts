import type * as vscode from "vscode";
import type { Account, AccountClient, NewAccount, SessionToken } from "./accountClient";

export type AccountApi = Pick<AccountClient, "register" | "login" | "logout" | "me">;
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

const SESSION_KEY = "aura.session";

/** Sesión de la cuenta en la extensión: el token solo vive cifrado en SecretStorage (ADR-004). */
export class AccountSession {
  private readonly api: AccountApi;
  private readonly secrets: SecretStorageLike;
  private readonly now: () => Date;

  constructor(options: { api: AccountApi; secrets: SecretStorageLike; now?: () => Date }) {
    this.api = options.api;
    this.secrets = options.secrets;
    this.now = options.now ?? (() => new Date());
  }

  register(account: NewAccount): Promise<Account> {
    return this.api.register(account);
  }

  async login(email: string, password: string): Promise<void> {
    const session = await this.api.login(email, password);
    await this.secrets.store(SESSION_KEY, JSON.stringify(session));
  }

  /**
   * Cierra la sesión en el backend y la borra en local, aunque el backend falle.
   * Devuelve false si no había una sesión vigente (no hay sesión o ya caducó).
   */
  async logout(): Promise<boolean> {
    const token = await this.currentToken();
    if (!token) return false;
    try {
      await this.api.logout(token);
    } catch {
      // Si el backend no responde, el token caducará allí solo; en local la sesión se cierra igual.
    }
    await this.secrets.delete(SESSION_KEY);
    return true;
  }

  /** Token de la sesión si sigue vigente; si caducó, la sesión se borra. */
  async currentToken(): Promise<string | undefined> {
    const session = await this.readSession();
    if (!session) return undefined;
    if (new Date(session.expiresAt).getTime() <= this.now().getTime()) {
      await this.secrets.delete(SESSION_KEY);
      return undefined;
    }
    return session.token;
  }

  /** Sesión guardada; si el valor está dañado, se borra para que el usuario no se quede bloqueado. */
  private async readSession(): Promise<SessionToken | undefined> {
    const raw = await this.secrets.get(SESSION_KEY);
    if (raw === undefined) return undefined;
    const session = parseSession(raw);
    if (!session) await this.secrets.delete(SESSION_KEY);
    return session;
  }
}

function parseSession(raw: string): SessionToken | undefined {
  try {
    const value = JSON.parse(raw) as Partial<SessionToken> | null;
    return typeof value?.token === "string" && typeof value.expiresAt === "string"
      ? { token: value.token, expiresAt: value.expiresAt }
      : undefined;
  } catch {
    return undefined;
  }
}
