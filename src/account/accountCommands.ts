import { AccountApiError } from "./accountClient";
import { LocalSessionNotForgottenError, type AccountSession } from "./accountSession";
import type { PendingLocalDeletion } from "./localAccountData";

/** Lo que los comandos necesitan de la interfaz de VS Code, inyectado para probarlos. */
export interface AccountUi {
  input(options: { title: string; prompt: string; password?: boolean }): PromiseLike<string | undefined>;
  /** Pide confirmación con un diálogo modal; true solo si el usuario pulsa `action`. */
  confirm(message: string, action: string): PromiseLike<boolean>;
  /** Muestra un error con una acción; true solo si el usuario la pulsa. */
  errorWithAction(message: string, action: string): PromiseLike<boolean>;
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

const LOCAL_DATA_FAILED =
  "La cuenta se ha eliminado del servidor, pero no se pudieron borrar los datos guardados en este equipo.";

const LOCAL_DATA_RESUME =
  "Los datos siguen guardados en este equipo. Ejecuta «AURA: Eliminar cuenta» para terminar de borrarlos.";

const LOCAL_DATA_NOT_RESUMABLE =
  "Los datos siguen guardados en este equipo y no se pudo guardar el borrado pendiente para retomarlo más tarde.";

const NOTHING_PENDING: PendingLocalDeletion = {
  isPending: async () => false,
  mark: async () => undefined,
  clear: async () => undefined,
};

/**
 * Solicita la baja de la cuenta tras pedir confirmación y la contraseña actual (RF-05, HU06). Solo si el backend
 * la confirma, borra los datos guardados en el equipo; si eso falla, ofrece reintentarlo y no da la baja por
 * terminada hasta conseguirlo (HU06-T05). El borrado queda pendiente hasta terminarlo: si el usuario deja de
 * reintentar, el comando lo retoma la próxima vez, sin volver a llamar al backend.
 */
export async function deleteAccount(
  session: Session,
  ui: AccountUi,
  deleteLocalData: () => Promise<void>,
  pending: PendingLocalDeletion = NOTHING_PENDING,
): Promise<void> {
  if (await pending.isPending()) return finishLocalDeletion(ui, deleteLocalData, pending);
  const confirmed = await ui.confirm(
    "¿Eliminar tu cuenta de AURA? Se borrarán tu cuenta y tus datos, y no se puede deshacer.",
    "Eliminar cuenta",
  );
  if (!confirmed) return;
  const values = await ask(ui, "Eliminar cuenta de AURA", [{ prompt: "Contraseña actual", password: true }]);
  if (!values) return;
  const [currentPassword = ""] = values;
  let deleted = false;
  await run(ui, async () => {
    // Sin respuesta del backend, la sesión local ya se ha cerrado, pero la baja no está confirmada (HU06-T04).
    deleted = await session.deleteAccount(currentPassword).catch((error: unknown) => {
      // La baja está confirmada aunque no se haya podido borrar la sesión: la limpieza local la vuelve a intentar.
      if (error instanceof LocalSessionNotForgottenError) return true;
      const noResponse = error instanceof AccountApiError && error.status === 0;
      throw noResponse ? new AccountApiError(0, `${error.message} ${UNCONFIRMED_DELETION}`) : error;
    });
    if (!deleted) ui.info("No hay ninguna sesión abierta. Inicia sesión para eliminar tu cuenta.");
  });
  if (!deleted) return;
  // Si no se puede guardar la marca, la limpieza se intenta igualmente: la cuenta ya no existe en el servidor.
  const marked = await pending.mark().then(() => true, () => false);
  await finishLocalDeletion(ui, deleteLocalData, pending, marked);
}

/**
 * Borra los datos locales y quita la marca de pendiente. Si el usuario deja de reintentar, explica cómo retomarlo,
 * o avisa de que no se podrá si no se guardó la marca.
 */
async function finishLocalDeletion(
  ui: AccountUi,
  deleteLocalData: () => Promise<void>,
  pending: PendingLocalDeletion,
  marked = true,
): Promise<void> {
  if (!(await deleteLocalDataWithRetry(ui, deleteLocalData))) {
    ui.error(marked ? LOCAL_DATA_RESUME : LOCAL_DATA_NOT_RESUMABLE);
    return;
  }
  await pending.clear();
  ui.info("Tu cuenta de AURA se ha eliminado.");
}

/** Borra los datos locales; si falla, ofrece reintentarlo. Devuelve false si el usuario deja de reintentar. */
async function deleteLocalDataWithRetry(ui: AccountUi, deleteLocalData: () => Promise<void>): Promise<boolean> {
  for (;;) {
    try {
      await deleteLocalData();
      return true;
    } catch {
      if (!(await ui.errorWithAction(LOCAL_DATA_FAILED, "Reintentar"))) return false;
    }
  }
}
