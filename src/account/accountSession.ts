import type * as vscode from "vscode";
import { AccountApiError, isDateText, type Account, type AccountClient, type NewAccount, type SessionToken } from "./accountClient";

export type AccountApi = Pick<
  AccountClient,
  "register" | "login" | "logout" | "deleteAccount" | "requestPasswordReset" | "confirmPasswordReset"
>;
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

const SESSION_KEY = "aura.session";
export { SESSION_KEY as accountSessionStorageKey };

/** Sesión guardada: el token, su caducidad y el origen HTTPS del servidor que la emitió. */
interface StoredSession extends SessionToken {
  origin: string;
}

/** La baja se ha hecho en el backend, pero no se ha podido borrar la sesión guardada en el equipo (HU06-T05). */
export class LocalSessionNotForgottenError extends Error {
  readonly accountDeleted = true;

  constructor() {
    super("La cuenta se ha eliminado del servidor, pero no se pudo cerrar la sesión en este equipo.");
  }
}

/** Sesión de la cuenta en la extensión: el token solo vive cifrado en SecretStorage (ADR-004). */
export class AccountSession {
  private readonly api: AccountApi;
  private readonly secrets: SecretStorageLike;
  private readonly origin: string;
  private readonly now: () => Date;

  /** `origin` es el del servidor al que habla `api`: una sesión de otro origen nunca se le envía. */
  constructor(options: { api: AccountApi; secrets: SecretStorageLike; origin: string; now?: () => Date }) {
    this.api = options.api;
    this.secrets = options.secrets;
    this.origin = options.origin;
    this.now = options.now ?? (() => new Date());
  }

  register(account: NewAccount): Promise<Account> {
    return this.api.register(account);
  }

  /**
   * Abre una sesión nueva. Si ya había una vigente, la revoca en el backend después de abrir la nueva,
   * para no dejarla viva hasta que caduque; si el nuevo inicio falla, la anterior se conserva.
   */
  async login(email: string, password: string): Promise<void> {
    const previous = await this.currentToken();
    const session = await this.api.login(email, password);
    const stored: StoredSession = { token: session.token, expiresAt: session.expiresAt, origin: this.origin };
    await this.secrets.store(SESSION_KEY, JSON.stringify(stored));
    if (previous) {
      await this.api.logout(previous).catch(() => {
        // Si no se puede revocar, la sesión anterior caducará sola en el backend.
      });
    }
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

  /** Pide un código de recuperación de la contraseña (HU13-T02). */
  requestPasswordReset(email: string): Promise<void> {
    return this.api.requestPasswordReset(email);
  }

  /**
   * Fija la contraseña nueva con el código. El backend cierra todas las sesiones del usuario,
   * así que la local se borra; si el backend rechaza el código, se conserva.
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await this.api.confirmPasswordReset(token, newPassword);
    await this.secrets.delete(SESSION_KEY);
  }

  /**
   * Solicita al backend la baja de la cuenta de la sesión con la contraseña actual (HU06) y borra la sesión local.
   * Devuelve false si no había una sesión vigente. Si el backend no responde, la sesión local se borra igualmente
   * y se propaga el error; si responde con un error, la sesión se conserva y se propaga el error.
   */
  async deleteAccount(currentPassword: string): Promise<boolean> {
    const token = await this.currentToken();
    if (!token) return false;
    try {
      await this.api.deleteAccount(token, currentPassword);
    } catch (error) {
      if (error instanceof AccountApiError && error.status === 0) await this.secrets.delete(SESSION_KEY);
      throw error;
    }
    // La baja ya está hecha: si falla el borrado local, el error lo dice para que se pueda retomar la limpieza.
    await this.forget().catch(() => {
      throw new LocalSessionNotForgottenError();
    });
    return true;
  }

  /** Borra la sesión guardada en el equipo sin llamar al backend, como parte de la limpieza tras la baja. */
  async forget(): Promise<void> {
    await this.secrets.delete(SESSION_KEY);
  }

  /**
   * Token de la sesión si sigue vigente y es de este servidor. Si caducó o la emitió otro servidor
   * (porque cambió `aura.accounts.url`), la sesión se borra en local sin enviar el token a nadie.
   */
  async currentToken(): Promise<string | undefined> {
    const session = await this.readSession();
    if (!session) return undefined;
    if (session.origin !== this.origin || Date.parse(session.expiresAt) <= this.now().getTime()) {
      await this.secrets.delete(SESSION_KEY);
      return undefined;
    }
    return session.token;
  }

  /** Sesión guardada; si el valor está dañado, se borra para que el usuario no se quede bloqueado. */
  private async readSession(): Promise<StoredSession | undefined> {
    const raw = await this.secrets.get(SESSION_KEY);
    if (raw === undefined) return undefined;
    const session = parseSession(raw);
    if (!session) await this.secrets.delete(SESSION_KEY);
    return session;
  }
}

function parseSession(raw: string): StoredSession | undefined {
  try {
    const value = JSON.parse(raw) as Partial<StoredSession> | null;
    return typeof value?.token === "string" && isDateText(value.expiresAt) && typeof value.origin === "string"
      ? { token: value.token, expiresAt: value.expiresAt, origin: value.origin }
      : undefined;
  } catch {
    return undefined;
  }
}
