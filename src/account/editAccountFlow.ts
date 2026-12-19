import type { QuickInputButton, QuickPickItem, QuickPickItemKind } from "vscode";
import { back, cancelled, prompt, type InputBoxLike, type QuickPickLike } from "../providers/ui/providerSteps";
import { AccountApiError, CONNECTION_FAILED_MESSAGE, type Account, type AccountChanges } from "./accountClient";

/** Funciones de la interfaz de VS Code que usa el formulario de la cuenta. */
export interface EditAccountUi {
  createQuickPick<T extends QuickPickItem>(): QuickPickLike<T>;
  createInputBox(): InputBoxLike;
  backButton: QuickInputButton;
  showInformationMessage(message: string): PromiseLike<unknown>;
  showWarningMessage(message: string, options: { modal: true }, ...items: string[]): PromiseLike<string | undefined>;
  showErrorMessage(message: string, ...actions: string[]): PromiseLike<string | undefined>;
  withProgress<T>(title: string, task: () => Promise<T>): PromiseLike<T>;
}

/** Lo que necesita el formulario: la sesión, la API de cuentas, la interfaz y cómo abrir el inicio de sesión. */
export interface EditAccountDeps {
  currentToken(): Promise<string | undefined>;
  me(token: string): Promise<Account>;
  updateProfile(token: string, changes: AccountChanges): Promise<Account>;
  changePassword(token: string, currentPassword: string, newPassword: string): Promise<void>;
  logIn(): unknown;
  ui: EditAccountUi;
}

const logInAction = "Iniciar sesión";
const expiredSession = "Tu sesión ha caducado. Inicia sesión para modificar tu cuenta.";
const unexpectedError = "Se ha producido un error inesperado. Inténtalo de nuevo.";

/** Sin conexión con el backend: el cliente lo indica con el código 0 y su mensaje fijo. */
function isConnectionFailure(error: unknown): boolean {
  return error instanceof AccountApiError && error.status === 0 && error.message === CONNECTION_FAILED_MESSAGE;
}

const isExpiredSession = (error: unknown) => error instanceof AccountApiError && error.status === 401;

/**
 * Mensaje de un error sin mensaje propio: CU-E11 sin conexión y CU-E12 en cualquier otro caso.
 * Nunca muestra el texto de un error desconocido, que podría llevar el token o una contraseña.
 */
function generalFailureMessage(error: unknown): string {
  return isConnectionFailure(error) ? CONNECTION_FAILED_MESSAGE : unexpectedError;
}

/** Muestra el error al cargar la cuenta (CU-E02, CU-E11 o CU-E12). */
async function reportFailure(deps: EditAccountDeps, error: unknown): Promise<void> {
  if (isExpiredSession(error)) await askToLogIn(deps, expiredSession);
  else await deps.ui.showErrorMessage(generalFailureMessage(error));
}

type Field = keyof AccountChanges;

/** Longitud en caracteres, no en unidades UTF-16, como la cuenta el backend. */
const length = (value: string) => [...value].length;
const isBlank = (value: string) => !/\S/.test(value);
const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validación de un texto obligatorio con longitud máxima (CU-V01 a CU-V04). */
function requiredText(empty: string, tooLong: string) {
  return (value: string) => isBlank(value) ? empty : length(value) > 100 ? tooLong : undefined;
}

const fields: { key: Field; label: string; validate: (value: string) => string | undefined }[] = [
  {
    key: "firstName",
    label: "Nombre",
    validate: requiredText("El nombre no puede estar vacío.", "El nombre no puede tener más de 100 caracteres."),
  },
  {
    key: "lastName",
    label: "Apellidos",
    validate: requiredText("Los apellidos no pueden estar vacíos.", "Los apellidos no pueden tener más de 100 caracteres."),
  },
  {
    key: "email",
    label: "Correo electrónico",
    validate: (value) => !emailShape.test(value) ? "Escribe un correo electrónico válido."
      : length(value) > 254 ? "El correo no puede tener más de 254 caracteres." : undefined,
  },
];

const saveAction = "Guardar cambios";
const passwordAction = "Cambiar contraseña…";
/** Valor de `QuickPickItemKind.Separator`; el enum de VS Code no existe fuera del editor. */
const separator = -1 as QuickPickItemKind;
const discardAction = "Descartar";

/** CU-C01: pregunta si se descartan los cambios pendientes. El «Cancelar» del diálogo sigue editando. */
async function confirmDiscard(ui: EditAccountUi, changes: AccountChanges): Promise<boolean> {
  if (Object.keys(changes).length === 0) return true;
  const choice = await ui.showWarningMessage(
    "Tienes cambios sin guardar. ¿Quieres descartarlos?", { modal: true }, discardAction, "Seguir editando");
  return choice === discardAction;
}

const invalidFieldMessages: Record<string, string> = {
  firstName: "Revisa el nombre: no es válido.",
  lastName: "Revisa los apellidos: no son válidos.",
  email: "Revisa el correo: no es válido.",
};

/** Mensaje de un fallo al guardar distinto de 401 (CU-E03, CU-E05 a CU-E07, CU-E10 a CU-E12). */
function saveFailureMessage(error: unknown): string {
  if (error instanceof AccountApiError && error.status === 409) return "Ese correo ya pertenece a otra cuenta. Usa otro.";
  if (error instanceof AccountApiError && error.status === 400) {
    return (error.field && invalidFieldMessages[error.field]) ?? "No se pudieron guardar los cambios. Revisa los datos e inténtalo de nuevo.";
  }
  return generalFailureMessage(error);
}

/** Datos de la lista, con su valor como descripción y «(modificado)» si tiene un cambio pendiente. */
function accountItems(account: Account, changes: AccountChanges): QuickPickItem[] {
  const items: QuickPickItem[] = fields.map(({ key, label }) => {
    const value = changes[key];
    return { label, description: value === undefined ? account[key] : `${value} (modificado)` };
  });
  items.push({ label: "", kind: separator }, { label: passwordAction });
  if (Object.keys(changes).length > 0) items.push({ label: saveAction });
  return items;
}

/** Muestra la lista de la cuenta y devuelve la etiqueta elegida, o cancelled si el usuario la cierra. */
function chooseFromList(ui: EditAccountUi, account: Account, changes: AccountChanges) {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = "Modificar cuenta de AURA";
  pick.ignoreFocusOut = true;
  pick.items = accountItems(account, changes);
  return prompt(pick, ui.backButton, () => pick.selectedItems[0]?.label);
}

/** Pide el valor nuevo de un dato, con su valor actual o el pendiente ya escrito, y lo valida al escribir. */
function askField(ui: EditAccountUi, { label, validate }: (typeof fields)[number], value: string) {
  const input = ui.createInputBox();
  input.title = label;
  input.value = value;
  input.password = false;
  input.ignoreFocusOut = true;
  input.buttons = [ui.backButton];
  input.onDidChangeValue((typed) => { input.validationMessage = validate(typed); });
  return prompt(input, ui.backButton, () => validate(input.value) === undefined ? input.value : undefined);
}

const passwordSteps: { prompt: string; validate: (value: string, previous: string[]) => string | undefined }[] = [
  {
    prompt: "Contraseña actual",
    validate: (value) => value === "" ? "Escribe tu contraseña actual."
      : length(value) > 256 ? "La contraseña actual no puede tener más de 256 caracteres." : undefined,
  },
  {
    prompt: "Contraseña nueva (entre 12 y 256 caracteres)",
    validate: (value) => length(value) < 12 || length(value) > 256 ? "La contraseña nueva debe tener entre 12 y 256 caracteres." : undefined,
  },
  {
    prompt: "Repite la contraseña nueva",
    validate: (value, previous) => value !== previous[1] ? "Las contraseñas no coinciden." : undefined,
  },
];

/** Un paso de la contraseña: campo oculto, siempre vacío, validado al escribir. */
function askPasswordStep(ui: EditAccountUi, index: number, previous: string[]) {
  const { prompt: text, validate } = passwordSteps[index]!;
  const input = ui.createInputBox();
  input.title = "Cambiar contraseña";
  input.step = index + 1;
  input.totalSteps = passwordSteps.length;
  input.prompt = text;
  input.password = true;
  input.value = "";
  input.ignoreFocusOut = true;
  input.buttons = index > 0 ? [ui.backButton] : [];
  input.onDidChangeValue((typed) => { input.validationMessage = validate(typed, previous); });
  return prompt(input, ui.backButton, () => validate(input.value, previous) === undefined ? input.value : undefined);
}

/**
 * Recorre los pasos de la contraseña desde `start`, conservando lo escrito en los pasos anteriores.
 * Atrás vuelve al paso anterior, vacío. Devuelve lo escrito en cada paso, o cancelled si el usuario pulsa Esc.
 */
async function askPasswords(ui: EditAccountUi, start: number, kept: string[]): Promise<string[] | typeof cancelled> {
  const values = kept.slice(0, start);
  let index = start;
  while (index < passwordSteps.length) {
    const value = await askPasswordStep(ui, index, values);
    if (value === cancelled) return cancelled;
    if (value === back) {
      index--;
      continue;
    }
    values[index] = value;
    index++;
  }
  return values;
}

/** Paso al que vuelve un error del cambio de contraseña y su mensaje (CU-E04, CU-E08 y CU-E09), si lo tiene. */
function passwordRetry(error: unknown): { step: number; message: string } | undefined {
  if (!(error instanceof AccountApiError)) return undefined;
  if (error.status === 403) return { step: 0, message: "La contraseña actual no es correcta." };
  if (error.status === 400 && error.field === "currentPassword") return { step: 0, message: "Revisa la contraseña actual: no es válida." };
  if (error.status === 400 && error.field === "newPassword") {
    return { step: 1, message: "Revisa la contraseña nueva: debe tener entre 12 y 256 caracteres." };
  }
  return undefined;
}

const formClosed = Symbol("formClosed");

/**
 * Cambia la contraseña con PUT /auth/me/password. Vuelve a la lista salvo con la sesión caducada,
 * que cierra el formulario. Las contraseñas solo viven en esta función.
 */
async function changeOwnPassword(deps: EditAccountDeps, token: string): Promise<typeof formClosed | void> {
  const { ui } = deps;
  let start = 0;
  let kept: string[] = [];
  for (;;) {
    const values = await askPasswords(ui, start, kept);
    if (values === cancelled) return;
    const [current, next] = values as [string, string];
    try {
      await ui.withProgress("Cambiando la contraseña…", () => deps.changePassword(token, current, next));
    } catch (error) {
      if (isExpiredSession(error)) {
        await askToLogIn(deps, expiredSession);
        return formClosed;
      }
      const retry = passwordRetry(error);
      if (!retry) {
        void ui.showErrorMessage(generalFailureMessage(error));
        return;
      }
      void ui.showErrorMessage(retry.message);
      start = retry.step;
      kept = values;
      continue;
    }
    void ui.showInformationMessage("Se ha cambiado la contraseña. Se han cerrado tus otras sesiones.");
    return;
  }
}

/** Lista de la cuenta: cada dato se edita en su campo y vuelve a la lista hasta que el usuario la cierra. */
async function editAccount(deps: EditAccountDeps, token: string, loaded: Account): Promise<void> {
  const { ui } = deps;
  let account = loaded;
  let changes: AccountChanges = {};
  for (;;) {
    const chosen = await chooseFromList(ui, account, changes);
    if (chosen === cancelled || chosen === back) {
      if (await confirmDiscard(ui, changes)) return;
      continue;
    }
    if (chosen === saveAction) {
      const pending = changes;
      try {
        account = await ui.withProgress("Guardando los cambios…", () => deps.updateProfile(token, pending));
      } catch (error) {
        if (isExpiredSession(error)) {
          await askToLogIn(deps, expiredSession);
          return;
        }
        void ui.showErrorMessage(saveFailureMessage(error));
        continue;
      }
      changes = {};
      void ui.showInformationMessage("Se han guardado los cambios de tu cuenta.");
      continue;
    }
    if (chosen === passwordAction) {
      if (await changeOwnPassword(deps, token) === formClosed) return;
      continue;
    }
    const field = fields.find(({ label }) => label === chosen);
    if (!field) continue;
    const value = await askField(ui, field, changes[field.key] ?? account[field.key]);
    if (value === cancelled || value === back) continue;
    if (value === account[field.key]) delete changes[field.key];
    else changes[field.key] = value;
  }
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
  let account: Account;
  try {
    account = await deps.ui.withProgress("Cargando tu cuenta…", () => deps.me(token));
  } catch (error) {
    await reportFailure(deps, error);
    return;
  }
  await editAccount(deps, token, account);
}
