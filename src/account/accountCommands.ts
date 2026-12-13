import { AccountApiError } from "./accountClient";
import type { AccountSession } from "./accountSession";

/** Lo que los comandos necesitan de la interfaz de VS Code, inyectado para probarlos. */
export interface AccountUi {
  input(options: { title: string; prompt: string; password?: boolean }): PromiseLike<string | undefined>;
  /** Pide confirmación con un diálogo modal; true solo si el usuario pulsa `action`. */
  confirm(message: string, action: string): PromiseLike<boolean>;
  info(message: string): void;
  error(message: string): void;
}

type Session = Pick<AccountSession, "register" | "login" | "logout" | "deleteAccount">;

/** Pide los datos en orden; si el usuario cancela alguno, devuelve undefined. */
async function ask(ui: AccountUi, title: string, fields: { prompt: string; password?: boolean }[]) {
  const values: string[] = [];
  for (const field of fields) {
    const value = await ui.input({ title, ...field });
    if (value === undefined) return undefined;
    values.push(value);
  }
  return values;
}

/**
 * Muestra el error de la API, o uno genérico sin detalles si es inesperado (RNF-11).
 * Devuelve false si la operación falló.
 */
async function run(ui: AccountUi, operation: () => Promise<void>): Promise<boolean> {
  try {
    await operation();
    return true;
  } catch (error) {
    ui.error(error instanceof AccountApiError ? error.message : "No se pudo completar la operación.");
    return false;
  }
}

export async function createAccount(session: Session, ui: AccountUi): Promise<void> {
  const values = await ask(ui, "Crear cuenta de AURA", [
    { prompt: "Nombre" },
    { prompt: "Apellidos" },
    { prompt: "Correo electrónico" },
    { prompt: "Contraseña (mínimo 12 caracteres)", password: true },
  ]);
  if (!values) return;
  const [firstName = "", lastName = "", email = "", password = ""] = values;
  await run(ui, async () => {
    await session.register({ firstName, lastName, email, password });
    ui.info("Cuenta creada. Ya puedes iniciar sesión.");
  });
}

export async function logIn(session: Session, ui: AccountUi): Promise<void> {
  const values = await ask(ui, "Iniciar sesión en AURA", [
    { prompt: "Correo electrónico" },
    { prompt: "Contraseña", password: true },
  ]);
  if (!values) return;
  const [email = "", password = ""] = values;
  await run(ui, async () => {
    await session.login(email, password);
    ui.info("Has iniciado sesión.");
  });
}

export async function logOut(session: Session, ui: AccountUi): Promise<void> {
  await run(ui, async () => {
    const closed = await session.logout();
    ui.info(closed === false ? "No hay ninguna sesión abierta." : "Has cerrado sesión.");
  });
}

type Recovery = Pick<AccountSession, "requestPasswordReset" | "resetPassword">;

/**
 * AURA: Recuperar contraseña (RF-04). Pide el código y, sin cerrar el flujo, espera a que el usuario lo pegue
 * desde su correo. Si cancela y vuelve a empezar, se pide un código nuevo y el anterior deja de valer; antes
 * de un minuto, el backend no emite otro y sigue valiendo el anterior.
 */
export async function recoverPassword(session: Recovery, ui: AccountUi): Promise<void> {
  const title = "Recuperar contraseña de AURA";
  const email = await ui.input({ title, prompt: "Correo electrónico" });
  if (email === undefined) return;
  const requested = await run(ui, async () => {
    await session.requestPasswordReset(email);
    ui.info("Si el correo está registrado, recibirás un código. Pégalo a continuación.");
  });
  if (!requested) return;
  const values = await ask(ui, title, [
    { prompt: "Código recibido por correo", password: true },
    { prompt: "Contraseña nueva (entre 12 y 256 caracteres)", password: true },
    { prompt: "Repite la contraseña nueva", password: true },
  ]);
  if (!values) return;
  const [token = "", newPassword = "", repeated = ""] = values;
  // La repetición solo se comprueba aquí, como en el diseño de HU08: el backend recibe la contraseña una vez.
  if (newPassword !== repeated) {
    ui.error("Las contraseñas no coinciden.");
    return;
  }
  await run(ui, async () => {
    await session.resetPassword(token, newPassword);
    ui.info("Contraseña cambiada. Inicia sesión con la contraseña nueva.");
  });
}

const UNCONFIRMED_DELETION =
  "Se ha cerrado la sesión en este equipo, pero puede que la cuenta no se haya eliminado: inicia sesión y vuelve a intentarlo.";

/** Solicita la baja de la cuenta tras pedir confirmación y la contraseña actual (RF-05, HU06). */
export async function deleteAccount(session: Session, ui: AccountUi): Promise<void> {
  const confirmed = await ui.confirm(
    "¿Eliminar tu cuenta de AURA? Se borrarán tu cuenta y tus datos, y no se puede deshacer.",
    "Eliminar cuenta",
  );
  if (!confirmed) return;
  const values = await ask(ui, "Eliminar cuenta de AURA", [{ prompt: "Contraseña actual", password: true }]);
  if (!values) return;
  const [currentPassword = ""] = values;
  await run(ui, async () => {
    // Sin respuesta del backend, la sesión local ya se ha cerrado, pero la baja no está confirmada (HU06-T04).
    const deleted = await session.deleteAccount(currentPassword).catch((error: unknown) => {
      const noResponse = error instanceof AccountApiError && error.status === 0;
      throw noResponse ? new AccountApiError(0, `${error.message} ${UNCONFIRMED_DELETION}`) : error;
    });
    ui.info(deleted ? "Tu cuenta de AURA se ha eliminado." : "No hay ninguna sesión abierta. Inicia sesión para eliminar tu cuenta.");
  });
}
