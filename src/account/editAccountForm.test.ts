import type { QuickInputButton, QuickPickItem } from "vscode";
import { describe, expect, it, vi } from "vitest";
import { AccountApiError, AccountClient, type Account, type AccountChanges } from "./accountClient";
import { runEditAccount, type EditAccountDeps } from "./editAccountFlow";

// Datos inventados: ni el token ni las contraseñas corresponden a una cuenta real.
const TOKEN = "token-inventado-de-prueba-0000000000000000000";
const CURRENT_PASSWORD = "contraseña-inventada-segura";
const NEW_PASSWORD = "otra-contraseña-inventada";
const ACCOUNT: Account = { id: "11111111-1111-1111-1111-111111111111", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };
const backButton: QuickInputButton = { iconPath: { id: "arrow-left" } as QuickInputButton["iconPath"], tooltip: "Atrás" };

type Listener<T> = (value: T) => void;

class Emitter<T> {
  private listeners: Listener<T>[] = [];
  readonly event = (listener: Listener<T>) => {
    this.listeners.push(listener);
    return { dispose: () => { this.listeners = this.listeners.filter((entry) => entry !== listener); } };
  };
  fire(value: T): void {
    for (const listener of [...this.listeners]) listener(value);
  }
}

/** Doble de los componentes QuickPick e InputBox de VS Code. */
class FakeInput {
  title: string | undefined;
  step: number | undefined;
  totalSteps: number | undefined;
  placeholder: string | undefined;
  prompt: string | undefined;
  buttons: readonly QuickInputButton[] = [];
  ignoreFocusOut = false;
  items: readonly QuickPickItem[] = [];
  selectedItems: readonly QuickPickItem[] = [];
  activeItems: readonly QuickPickItem[] = [];
  canSelectMany = false;
  value = "";
  password = false;
  validationMessage: string | undefined;
  visible = false;

  private readonly accepted = new Emitter<void>();
  private readonly hidden = new Emitter<void>();
  private readonly triggered = new Emitter<QuickInputButton>();
  private readonly changed = new Emitter<string>();
  readonly onDidAccept = this.accepted.event;
  readonly onDidHide = this.hidden.event;
  readonly onDidTriggerButton = this.triggered.event;
  readonly onDidChangeValue = this.changed.event;

  constructor(readonly kind: "quickPick" | "inputBox", private readonly onShow: (input: FakeInput) => void) {}

  show(): void { this.visible = true; this.onShow(this); }
  hide(): void { if (!this.visible) return; this.visible = false; this.hidden.fire(); }
  dispose(): void { this.visible = false; }

  /** Simula que el usuario elige un elemento por su etiqueta. */
  choose(label: string): void {
    const chosen = this.items.filter((item) => item.label === label);
    expect(chosen, `no hay ningún elemento «${label}»`).toHaveLength(1);
    this.selectedItems = chosen;
    this.activeItems = chosen;
    this.accepted.fire();
  }

  /** Simula que el usuario escribe un valor, sin aceptarlo. */
  write(value: string): void {
    this.value = value;
    this.changed.fire(value);
  }

  /** Simula que el usuario escribe un valor y acepta. */
  type(value: string): void {
    this.write(value);
    this.accepted.fire();
  }

  back(): void { this.triggered.fire(backButton); }

  /** Etiqueta y descripción de cada elemento, como las ve el usuario. */
  rows(): [string, string | undefined][] {
    return this.items.filter((item) => item.label !== "").map((item) => [item.label, item.description]);
  }

  labels(): string[] {
    return this.rows().map(([label]) => label);
  }
}

interface Options {
  updateProfile?: (token: string, changes: AccountChanges) => Promise<Account>;
  changePassword?: (token: string, current: string, next: string) => Promise<void>;
  warningChoice?: string;
  errorAction?: string;
}

function setup(options: Options = {}) {
  const shown: FakeInput[] = [];
  let consumed = 0;
  const ui = {
    createQuickPick: () => new FakeInput("quickPick", (input) => shown.push(input)),
    createInputBox: () => new FakeInput("inputBox", (input) => shown.push(input)),
    backButton,
    showInformationMessage: vi.fn(async (_message: string) => undefined),
    showErrorMessage: vi.fn(async (_message: string, ..._actions: string[]) => options.errorAction),
    showWarningMessage: vi.fn(async (_message: string, _options: { modal: boolean }, ..._items: string[]) => options.warningChoice),
    withProgress: vi.fn(<T>(_title: string, task: () => Promise<T>) => task()),
  };
  const deps = {
    currentToken: vi.fn(async () => TOKEN),
    me: vi.fn(async () => ACCOUNT),
    updateProfile: vi.fn(options.updateProfile ?? (async (_token: string, changes: AccountChanges) => ({ ...ACCOUNT, ...changes }))),
    changePassword: vi.fn(options.changePassword ?? (async () => undefined)),
    logIn: vi.fn(),
    ui,
  };

  /** Espera a que el formulario muestre el siguiente componente. */
  async function next(): Promise<FakeInput> {
    for (let attempt = 0; attempt < 50 && shown.length <= consumed; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(shown.length, "el formulario no ha mostrado el siguiente paso").toBeGreaterThan(consumed);
    return shown[consumed++]!;
  }

  /** Comprueba que el formulario ha terminado sin mostrar nada más. */
  async function finished(flow: Promise<void>): Promise<void> {
    await flow;
    expect(shown.length, "el formulario ha mostrado un paso de más").toBe(consumed);
  }

  return { deps, flowDeps: deps as unknown as EditAccountDeps, ui, next, finished };
}

describe("editar nombre, apellidos y correo (HU08-T09)", () => {
  it("abre el campo con el valor actual y botón Atrás, y marca el dato cambiado", async () => {
    const { flowDeps, next, finished } = setup({ warningChoice: "Descartar" });
    const flow = runEditAccount(flowDeps);

    (await next()).choose("Apellidos");
    const field = await next();
    expect(field.kind).toBe("inputBox");
    expect(field.title).toBe("Apellidos");
    expect(field.value).toBe("Lovelace");
    expect(field.password).toBe(false);
    expect(field.buttons).toContain(backButton);
    field.type("Byron");

    const list = await next();
    expect(list.rows()).toContainEqual(["Apellidos", "Byron (modificado)"]);
    expect(list.labels()).toContain("Guardar cambios");
    list.hide();
    await finished(flow);
  });

  it("deja de marcar un dato que vuelve a su valor original", async () => {
    const { flowDeps, next, finished } = setup();
    const flow = runEditAccount(flowDeps);

    (await next()).choose("Apellidos");
    (await next()).type("Byron");
    (await next()).choose("Apellidos");
    const field = await next();
    expect(field.value).toBe("Byron");
    field.type("Lovelace");

    const list = await next();
    expect(list.rows()).toContainEqual(["Apellidos", "Lovelace"]);
    expect(list.labels()).not.toContain("Guardar cambios");
    list.hide();
    await finished(flow);
  });

  it.each(["Atrás", "Esc"])("con %s vuelve a la lista sin cambiar el dato", async (how) => {
    const { flowDeps, next, finished } = setup();
    const flow = runEditAccount(flowDeps);

    (await next()).choose("Nombre");
    const field = await next();
    field.write("Augusta");
    if (how === "Atrás") field.back();
    else field.hide();

    const list = await next();
    expect(list.rows()).toContainEqual(["Nombre", "Ada"]);
    expect(list.labels()).not.toContain("Guardar cambios");
    list.hide();
    await finished(flow);
  });

  it("guarda varios cambios pendientes a la vez en la lista", async () => {
    const { flowDeps, next, finished } = setup({ warningChoice: "Descartar" });
    const flow = runEditAccount(flowDeps);

    (await next()).choose("Nombre");
    (await next()).type("Augusta");
    (await next()).choose("Correo electrónico");
    (await next()).type("Ada@Example.com");

    const list = await next();
    expect(list.rows()).toEqual(expect.arrayContaining([
      ["Nombre", "Augusta (modificado)"],
      ["Apellidos", "Lovelace"],
      ["Correo electrónico", "Ada@Example.com (modificado)"],
    ]));
    list.hide();
    await finished(flow);
  });
});

describe("validar nombre, apellidos y correo al escribir (HU08-T09)", () => {
  const longEmail = `${"a".repeat(243)}@example.com`;

  it.each([
    ["Nombre", "", "El nombre no puede estar vacío."],
    ["Nombre", "   ", "El nombre no puede estar vacío."],
    ["Nombre", "a".repeat(101), "El nombre no puede tener más de 100 caracteres."],
    ["Apellidos", "", "Los apellidos no pueden estar vacíos."],
    ["Apellidos", "\t ", "Los apellidos no pueden estar vacíos."],
    ["Apellidos", "b".repeat(101), "Los apellidos no pueden tener más de 100 caracteres."],
    ["Correo electrónico", "", "Escribe un correo electrónico válido."],
    ["Correo electrónico", "ada", "Escribe un correo electrónico válido."],
    ["Correo electrónico", "ada@example", "Escribe un correo electrónico válido."],
    ["Correo electrónico", "ada @example.com", "Escribe un correo electrónico válido."],
    ["Correo electrónico", longEmail, "El correo no puede tener más de 254 caracteres."],
  ])("%s con «%s» muestra su error y no se acepta", async (label, value, message) => {
    const { deps, flowDeps, next, finished } = setup();
    const flow = runEditAccount(flowDeps);

    (await next()).choose(label);
    const field = await next();
    field.write(value);
    expect(field.validationMessage).toBe(message);
    field.type(value);
    expect(field.visible).toBe(true);

    field.hide();
    const list = await next();
    expect(list.labels()).not.toContain("Guardar cambios");
    list.hide();
    await finished(flow);
    expect(deps.updateProfile).not.toHaveBeenCalled();
  });

  it.each([
    ["Nombre", "😀".repeat(100)],
    ["Apellidos", "ñ".repeat(100)],
    ["Correo electrónico", `${"a".repeat(242)}@example.com`],
  ])("%s admite el límite exacto contando caracteres, no unidades UTF-16", async (label, value) => {
    const { flowDeps, next, finished } = setup({ warningChoice: "Descartar" });
    const flow = runEditAccount(flowDeps);

    (await next()).choose(label);
    const field = await next();
    field.write("");
    field.write(value);
    expect(field.validationMessage).toBeUndefined();
    field.type(value);

    const list = await next();
    expect(list.rows()).toContainEqual([label, `${value} (modificado)`]);
    list.hide();
    await finished(flow);
  });
});

describe("cerrar la lista con cambios pendientes (HU08-T09)", () => {
  const question = "Tienes cambios sin guardar. ¿Quieres descartarlos?";

  async function withPendingChange(options: Options) {
    const context = setup(options);
    const flow = runEditAccount(context.flowDeps);
    (await context.next()).choose("Nombre");
    (await context.next()).type("Augusta");
    return { ...context, flow };
  }

  it("sin cambios, cierra el formulario sin preguntar", async () => {
    const { ui, flowDeps, next, finished } = setup();
    const flow = runEditAccount(flowDeps);

    (await next()).hide();
    await finished(flow);
    expect(ui.showWarningMessage).not.toHaveBeenCalled();
  });

  it("con Descartar, cierra el formulario sin guardar", async () => {
    const { deps, ui, next, finished, flow } = await withPendingChange({ warningChoice: "Descartar" });

    (await next()).hide();
    await finished(flow);
    expect(ui.showWarningMessage).toHaveBeenCalledExactlyOnceWith(question, { modal: true }, "Descartar", "Seguir editando");
    expect(deps.updateProfile).not.toHaveBeenCalled();
  });

  it.each([
    ["Seguir editando", "Seguir editando"],
    ["Cancelar del diálogo", undefined],
  ])("con %s, vuelve a la lista con los cambios", async (_case, choice) => {
    const { ui, next, finished, flow } = await withPendingChange(choice === undefined ? {} : { warningChoice: choice });

    (await next()).hide();
    const list = await next();
    expect(ui.showWarningMessage).toHaveBeenCalledOnce();
    expect(list.rows()).toContainEqual(["Nombre", "Augusta (modificado)"]);
    expect(list.labels()).toContain("Guardar cambios");

    ui.showWarningMessage.mockResolvedValueOnce("Descartar");
    list.hide();
    await finished(flow);
  });
});

describe("guardar los cambios (HU08-T09)", () => {
  it("envía solo los datos cambiados y abre la lista con los datos que devuelve el backend", async () => {
    const saved: Account = { ...ACCOUNT, firstName: "Augusta", email: "augusta@example.org" };
    const { deps, ui, flowDeps, next, finished } = setup({ updateProfile: async () => saved });
    const flow = runEditAccount(flowDeps);

    (await next()).choose("Nombre");
    (await next()).type("Augusta");
    (await next()).choose("Correo electrónico");
    (await next()).type("Augusta@Example.org");
    (await next()).choose("Guardar cambios");

    const list = await next();
    expect(ui.withProgress).toHaveBeenCalledWith("Guardando los cambios…", expect.any(Function));
    expect(deps.updateProfile).toHaveBeenCalledExactlyOnceWith(TOKEN, { firstName: "Augusta", email: "Augusta@Example.org" });
    expect(ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("Se han guardado los cambios de tu cuenta.");
    expect(list.rows()).toEqual(expect.arrayContaining([
      ["Nombre", "Augusta"],
      ["Apellidos", "Lovelace"],
      ["Correo electrónico", "augusta@example.org"],
    ]));
    expect(list.labels()).not.toContain("Guardar cambios");

    list.hide();
    await finished(flow);
    expect(ui.showWarningMessage).not.toHaveBeenCalled();
  });
});

describe("errores al guardar los cambios (HU08-T09)", () => {
  const unexpected = "Se ha producido un error inesperado. Inténtalo de nuevo.";

  async function saveWithError(error: unknown, options: Options = {}) {
    const context = setup({ ...options, updateProfile: async () => { throw error; } });
    const flow = runEditAccount(context.flowDeps);
    (await context.next()).choose("Correo electrónico");
    (await context.next()).type("augusta@example.org");
    (await context.next()).choose("Guardar cambios");
    return { ...context, flow };
  }

  it.each([
    ["el correo ya existe", new AccountApiError(409, "Ya existe una cuenta con ese correo."), "Ese correo ya pertenece a otra cuenta. Usa otro."],
    ["el backend rechaza el nombre", new AccountApiError(400, "Los datos de la cuenta no son válidos.", "firstName"), "Revisa el nombre: no es válido."],
    ["el backend rechaza los apellidos", new AccountApiError(400, "Los datos de la cuenta no son válidos.", "lastName"), "Revisa los apellidos: no son válidos."],
    ["el backend rechaza el correo", new AccountApiError(400, "Los datos de la cuenta no son válidos.", "email"), "Revisa el correo: no es válido."],
    ["el backend rechaza otro campo", new AccountApiError(400, "Los datos de la cuenta no son válidos.", "role"), "No se pudieron guardar los cambios. Revisa los datos e inténtalo de nuevo."],
    ["el backend rechaza los datos sin decir cuál", new AccountApiError(400, "Los datos de la cuenta no son válidos."), "No se pudieron guardar los cambios. Revisa los datos e inténtalo de nuevo."],
    ["no hay conexión", new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."), "No se pudo conectar con el servidor de cuentas."],
    ["la respuesta no tiene los datos esperados", new AccountApiError(0, "El servidor de cuentas ha devuelto una respuesta no válida."), unexpected],
    ["hay un error interno", new AccountApiError(500, "El servidor de cuentas ha devuelto un error inesperado."), unexpected],
    ["hay un error desconocido", new Error(`detalle con ${TOKEN}`), unexpected],
  ])("si %s, muestra su mensaje y vuelve a la lista con los cambios pendientes", async (_case, error, message) => {
    const { deps, ui, next, finished, flow } = await saveWithError(error, { warningChoice: "Descartar" });

    const list = await next();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(list.rows()).toContainEqual(["Correo electrónico", "augusta@example.org (modificado)"]);
    expect(list.labels()).toContain("Guardar cambios");
    expect(JSON.stringify(ui.showErrorMessage.mock.calls)).not.toContain(TOKEN);

    list.hide();
    await finished(flow);
    expect(deps.logIn).not.toHaveBeenCalled();
  });

  it("con la sesión caducada, lo indica con Iniciar sesión y cierra el formulario", async () => {
    const { deps, ui, finished, flow } = await saveWithError(
      new AccountApiError(401, "La sesión no es válida."), { errorAction: "Iniciar sesión" });

    await finished(flow);
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "Tu sesión ha caducado. Inicia sesión para modificar tu cuenta.", "Iniciar sesión");
    expect(deps.logIn).toHaveBeenCalledOnce();
    expect(ui.showWarningMessage).not.toHaveBeenCalled();
  });
});

describe("pasos para cambiar la contraseña (HU08-T09)", () => {
  async function openPasswordSteps(options: Options = {}) {
    const context = setup(options);
    const flow = runEditAccount(context.flowDeps);
    const list = await context.next();
    list.choose("Cambiar contraseña…");
    return { ...context, flow, list };
  }

  it("la lista ofrece Cambiar contraseña… separada de los datos", async () => {
    const { flowDeps, next, finished } = setup();
    const flow = runEditAccount(flowDeps);

    const list = await next();
    expect(list.items.map((item) => [item.label, item.kind])).toEqual([
      ["Nombre", undefined],
      ["Apellidos", undefined],
      ["Correo electrónico", undefined],
      ["", -1],
      ["Cambiar contraseña…", undefined],
    ]);
    list.hide();
    await finished(flow);
  });

  it("pide la contraseña actual, la nueva y su repetición en campos ocultos y vacíos", async () => {
    const { next, finished, flow } = await openPasswordSteps();

    const current = await next();
    expect(current).toMatchObject({
      kind: "inputBox", title: "Cambiar contraseña", step: 1, totalSteps: 3,
      prompt: "Contraseña actual", password: true, value: "", ignoreFocusOut: true, buttons: [],
    });
    current.type(CURRENT_PASSWORD);
    const fresh = await next();
    expect(fresh).toMatchObject({
      kind: "inputBox", title: "Cambiar contraseña", step: 2, totalSteps: 3,
      prompt: "Contraseña nueva (entre 12 y 256 caracteres)", password: true, value: "", buttons: [backButton],
    });
    fresh.type(NEW_PASSWORD);
    const repeated = await next();
    expect(repeated).toMatchObject({
      kind: "inputBox", title: "Cambiar contraseña", step: 3, totalSteps: 3,
      prompt: "Repite la contraseña nueva", password: true, value: "", buttons: [backButton],
    });
    repeated.hide();

    (await next()).hide();
    await finished(flow);
  });

  it.each([
    [1, "", "Escribe tu contraseña actual."],
    [1, "c".repeat(257), "La contraseña actual no puede tener más de 256 caracteres."],
    [2, "corta-11ch!", "La contraseña nueva debe tener entre 12 y 256 caracteres."],
    [2, "n".repeat(257), "La contraseña nueva debe tener entre 12 y 256 caracteres."],
    [3, "otra-contraseña-distinta", "Las contraseñas no coinciden."],
  ])("en el paso %i, «%s» muestra su error y no avanza", async (step, value, message) => {
    const { deps, next, finished, flow } = await openPasswordSteps();

    let input = await next();
    if (step > 1) { input.type(CURRENT_PASSWORD); input = await next(); }
    if (step > 2) { input.type(NEW_PASSWORD); input = await next(); }
    input.write(value);
    expect(input.validationMessage).toBe(message);
    input.type(value);
    expect(input.visible).toBe(true);

    input.hide();
    (await next()).hide();
    await finished(flow);
    expect(deps.changePassword).not.toHaveBeenCalled();
  });

  it.each([
    [1, "😀".repeat(256)],
    [2, "😀".repeat(12)],
    [2, "😀".repeat(256)],
  ])("en el paso %i admite el límite exacto contando caracteres", async (step, value) => {
    const { next, finished, flow } = await openPasswordSteps();

    let input = await next();
    if (step > 1) { input.type(CURRENT_PASSWORD); input = await next(); }
    input.write(value);
    expect(input.validationMessage).toBeUndefined();
    input.type(value);
    const following = await next();
    expect(following.step).toBe(step + 1);

    following.hide();
    (await next()).hide();
    await finished(flow);
  });

  it("Atrás vuelve al paso anterior con el campo vacío", async () => {
    const { next, finished, flow } = await openPasswordSteps();

    (await next()).type(CURRENT_PASSWORD);
    (await next()).type(NEW_PASSWORD);
    (await next()).back();
    const fresh = await next();
    expect(fresh).toMatchObject({ step: 2, value: "" });
    fresh.back();
    const current = await next();
    expect(current).toMatchObject({ step: 1, value: "" });
    current.hide();

    (await next()).hide();
    await finished(flow);
  });

  it("Esc en un paso vuelve a la lista con los cambios pendientes", async () => {
    const { deps, flowDeps, next, finished } = setup({ warningChoice: "Descartar" });
    const flow = runEditAccount(flowDeps);

    (await next()).choose("Nombre");
    (await next()).type("Augusta");
    (await next()).choose("Cambiar contraseña…");
    (await next()).type(CURRENT_PASSWORD);
    (await next()).hide();

    const list = await next();
    expect(list.rows()).toContainEqual(["Nombre", "Augusta (modificado)"]);
    list.hide();
    await finished(flow);
    expect(deps.changePassword).not.toHaveBeenCalled();
  });
});

describe("cambiar la contraseña (HU08-T09)", () => {
  const unexpected = "Se ha producido un error inesperado. Inténtalo de nuevo.";

  /** Abre los pasos con un cambio pendiente en el nombre y los completa. */
  async function changePassword(options: Options = {}) {
    const context = setup(options);
    const flow = runEditAccount(context.flowDeps);
    (await context.next()).choose("Nombre");
    (await context.next()).type("Augusta");
    (await context.next()).choose("Cambiar contraseña…");
    await completeSteps(context.next, 1);
    return { ...context, flow };
  }

  async function completeSteps(next: () => Promise<FakeInput>, from: number) {
    const values = [CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD];
    for (let step = from; step <= 3; step++) {
      const input = await next();
      expect(input).toMatchObject({ step, value: "" });
      input.type(values[step - 1]!);
    }
  }

  it("envía la actual y la nueva, lo confirma y vuelve a la lista con los cambios pendientes", async () => {
    const { deps, ui, next, finished, flow } = await changePassword({ warningChoice: "Descartar" });

    const list = await next();
    expect(ui.withProgress).toHaveBeenCalledWith("Cambiando la contraseña…", expect.any(Function));
    expect(deps.changePassword).toHaveBeenCalledExactlyOnceWith(TOKEN, CURRENT_PASSWORD, NEW_PASSWORD);
    expect(ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("Se ha cambiado la contraseña. Se han cerrado tus otras sesiones.");
    expect(list.rows()).toContainEqual(["Nombre", "Augusta (modificado)"]);
    expect(deps.updateProfile).not.toHaveBeenCalled();
    list.hide();
    await finished(flow);
  });

  it.each([
    ["la contraseña actual no es correcta", new AccountApiError(403, "La contraseña actual no es correcta."), "La contraseña actual no es correcta.", 1],
    ["el backend rechaza la contraseña actual", new AccountApiError(400, "Los datos de la cuenta no son válidos.", "currentPassword"), "Revisa la contraseña actual: no es válida.", 1],
    ["el backend rechaza la contraseña nueva", new AccountApiError(400, "Los datos de la cuenta no son válidos.", "newPassword"), "Revisa la contraseña nueva: debe tener entre 12 y 256 caracteres.", 2],
  ])("si %s, muestra su mensaje y vuelve a su paso vacío", async (_case, error, message, step) => {
    let attempts = 0;
    const { deps, ui, next, finished, flow } = await changePassword({
      warningChoice: "Descartar",
      changePassword: async () => { if (attempts++ === 0) throw error; },
    });

    await completeSteps(next, step);
    const list = await next();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message);
    expect(deps.changePassword).toHaveBeenCalledTimes(2);
    expect(deps.changePassword).toHaveBeenLastCalledWith(TOKEN, CURRENT_PASSWORD, NEW_PASSWORD);
    expect(ui.showInformationMessage).toHaveBeenCalledExactlyOnceWith("Se ha cambiado la contraseña. Se han cerrado tus otras sesiones.");
    list.hide();
    await finished(flow);
  });

  it.each([
    ["no hay conexión", new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."), "No se pudo conectar con el servidor de cuentas."],
    ["el backend rechaza los datos sin decir cuál", new AccountApiError(400, "Los datos de la cuenta no son válidos."), unexpected],
    ["hay un error interno", new AccountApiError(500, "El servidor de cuentas ha devuelto un error inesperado."), unexpected],
    ["hay un error desconocido", new Error(`detalle con ${TOKEN} y ${NEW_PASSWORD}`), unexpected],
  ])("si %s, muestra su mensaje y vuelve a la lista con los cambios pendientes", async (_case, error, message) => {
    const { ui, next, finished, flow } = await changePassword({
      warningChoice: "Descartar",
      changePassword: async () => { throw error; },
    });

    const list = await next();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(list.rows()).toContainEqual(["Nombre", "Augusta (modificado)"]);
    list.hide();
    await finished(flow);
  });

  it.each([
    ["un 200 vacío", undefined],
    ["un 200 con {}", {}],
  ])("si el backend responde %s en lugar de 204, muestra el error inesperado y vuelve a la lista con los cambios pendientes", async (_case, body) => {
    const client = new AccountClient("https://localhost:8443", async () => ({ status: 200, body }));
    const { ui, next, finished, flow } = await changePassword({
      warningChoice: "Descartar",
      changePassword: (token, current, next) => client.changePassword(token, current, next),
    });

    const list = await next();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(unexpected);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(list.rows()).toContainEqual(["Nombre", "Augusta (modificado)"]);
    list.hide();
    await finished(flow);
  });

  it("con la sesión caducada, lo indica con Iniciar sesión y cierra el formulario", async () => {
    const { deps, ui, finished, flow } = await changePassword({
      errorAction: "Iniciar sesión",
      changePassword: async () => { throw new AccountApiError(401, "La sesión no es válida."); },
    });

    await finished(flow);
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "Tu sesión ha caducado. Inicia sesión para modificar tu cuenta.", "Iniciar sesión");
    expect(deps.logIn).toHaveBeenCalledOnce();
    expect(ui.showWarningMessage).not.toHaveBeenCalled();
  });
});

describe("las contraseñas y el token no salen del formulario (HU08-T09, RNF-01, RNF-02)", () => {
  it.each([
    ["con éxito", async () => undefined],
    ["con la contraseña actual incorrecta", async () => { throw new AccountApiError(403, "La contraseña actual no es correcta."); }],
    ["con un error que repite los datos", async () => { throw new Error(`${TOKEN} ${CURRENT_PASSWORD} ${NEW_PASSWORD}`); }],
  ])("%s, ningún mensaje ni registro las incluye y ningún campo se rellena con ellas", async (_case, changePassword) => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    const shownInputs: FakeInput[] = [];
    const { ui, flowDeps, next, finished } = setup({ changePassword, warningChoice: "Descartar" });
    const flow = runEditAccount(flowDeps);
    const take = async () => { const input = await next(); shownInputs.push(input); return input; };

    (await take()).choose("Cambiar contraseña…");
    (await take()).type(CURRENT_PASSWORD);
    (await take()).type(NEW_PASSWORD);
    (await take()).type(NEW_PASSWORD);
    let input = await take();
    while (input.kind === "inputBox") {
      input.hide();
      input = await take();
    }
    input.hide();
    await finished(flow);

    const calls = JSON.stringify([
      ui.showErrorMessage.mock.calls, ui.showInformationMessage.mock.calls,
      ui.showWarningMessage.mock.calls, ui.withProgress.mock.calls,
      ...logs.map((spy) => spy.mock.calls),
    ]);
    for (const secret of [TOKEN, CURRENT_PASSWORD, NEW_PASSWORD]) expect(calls).not.toContain(secret);
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
    const passwordInputs = shownInputs.filter((shown) => shown.password);
    expect(passwordInputs.length).toBeGreaterThanOrEqual(3);
    for (const shown of [...shownInputs]) {
      expect([shown.title, shown.prompt, shown.placeholder, ...shown.items.map((item) => `${item.label} ${item.description}`)].join(" "))
        .not.toMatch(new RegExp(`${CURRENT_PASSWORD}|${NEW_PASSWORD}`));
    }
    for (const spy of logs) spy.mockRestore();
  });
});
