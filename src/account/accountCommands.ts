import type { AccountSession } from "./accountSession";

/** Lo que los comandos necesitan de la interfaz de VS Code, inyectado para probarlos. */
export interface AccountUi {
  input(options: { title: string; prompt: string; password?: boolean }): PromiseLike<string | undefined>;
  info(message: string): void;
  error(message: string): void;
}

type Session = Pick<AccountSession, "register" | "login" | "logout">;

export async function createAccount(_session: Session, _ui: AccountUi): Promise<void> {
  throw new Error("No implementado");
}

export async function logIn(_session: Session, _ui: AccountUi): Promise<void> {
  throw new Error("No implementado");
}

export async function logOut(_session: Session, _ui: AccountUi): Promise<void> {
  throw new Error("No implementado");
}
