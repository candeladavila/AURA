import type { QuickInputButton, QuickPickItem } from "vscode";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountClient, type Account, type HttpResponse, type Transport } from "./accountClient";
import { AccountSession, type SecretStorageLike } from "./accountSession";
import { runEditAccount, type EditAccountUi } from "./editAccountFlow";

/**
 * Pruebas de integración de la modificación de la cuenta en el equipo (HU08-T10): el formulario de
 * **AURA: Modificar cuenta**, la sesión y el cliente reales, cableados como en `registerAccountCommands.ts`. El backend
 * es un doble que cumple el contrato de `PATCH /auth/me` y `PUT /auth/me/password` (docs/backend/api-cuentas.md), que
 * prueba su propia suite.
 */

// Datos inventados: ninguna contraseña corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const NEW_PASSWORD = "otra-contraseña-inventada";
const WRONG_PASSWORD = "contraseña-equivocada-inventada";
const SHORT_PASSWORD = "corta-11-ch";
const ORIGIN = "https://localhost:8443";
const ADA: Account = { id: "11111111-1111-1111-1111-111111111111", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };
const GRACE_EMAIL = "grace@example.com";
const ACCOUNT_LABELS = ["Nombre", "Apellidos", "Correo electrónico"];
const backButton: QuickInputButton = { iconPath: { id: "arrow-left" } as QuickInputButton["iconPath"], tooltip: "Atrás" };

/** Formato de correo del backend en los casos de la prueba: rechaza, por ejemplo, dos puntos seguidos en el dominio. */
const validEmail = (email: string) => /^[^\s@]+@[^\s@.-][^\s@]*\.[^\s@]+$/.test(email) && !email.includes("..");

/** Backend de cuentas mínimo según el contrato: la cuenta de Ada, otra cuenta con su correo y los tokens. */
class FakeBackend {
  account: Account = { ...ADA };
  password = PASSWORD;
  readonly tokens = new Set<string>();
  readonly requests: { method: string; path: string; body: Record<string, unknown> }[] = [];
  private issued = 0;

  readonly transport: Transport = async ({ method, url, headers, body }): Promise<HttpResponse> => {
    const payload = body === undefined ? {} : (JSON.parse(body) as Record<string, unknown>);
    this.requests.push({ method, path: url.pathname, body: payload });
    const bearer = headers.authorization?.replace(/^Bearer /, "");
    if (method === "POST" && url.pathname === "/auth/login") {
      if (payload["email"] !== this.account.email || payload["password"] !== this.password) {
        return { status: 401, body: { message: "Correo o contraseña incorrectos." } };
      }
      const token = `token-inventado-${++this.issued}`;
      this.tokens.add(token);
      return { status: 200, body: { token, expiresAt: "2099-01-01T00:00:00.000Z" } };
    }
    if (bearer === undefined || !this.tokens.has(bearer)) return { status: 401, body: { message: "La sesión no es válida." } };
    if (method === "GET" && url.pathname === "/auth/me") return { status: 200, body: this.account };
    if (method === "PATCH" && url.pathname === "/auth/me") return this.updateProfile(payload);
    if (method === "PUT" && url.pathname === "/auth/me/password") return this.changePassword(bearer, payload);
    return { status: 404, body: { message: "La ruta no existe." } };
  };

  private updateProfile(payload: Record<string, unknown>): HttpResponse {
    const invalid = (field?: string) =>
      ({ status: 400, body: { message: "Los datos de la cuenta no son válidos.", ...(field ? { field } : {}) } });
    const keys = Object.keys(payload);
    if (keys.length === 0 || keys.some((key) => !["firstName", "lastName", "email"].includes(key))) return invalid();
    for (const name of ["firstName", "lastName"] as const) {
      const value = payload[name];
      if (value !== undefined && (typeof value !== "string" || !/\S/.test(value) || [...value].length > 100)) return invalid(name);
    }
    const email = payload["email"];
    if (email !== undefined && (typeof email !== "string" || !validEmail(email))) return invalid("email");
    if (typeof email === "string" && email.toLowerCase() === GRACE_EMAIL) {
      return { status: 409, body: { message: "Ya existe una cuenta con ese correo." } };
    }
    this.account = { ...this.account, ...payload };
    return { status: 200, body: this.account };
  }

  private changePassword(bearer: string, payload: Record<string, unknown>): HttpResponse {
    const next = payload["newPassword"];
    if (typeof next !== "string" || [...next].length < 12 || [...next].length > 256) {
      return { status: 400, body: { message: "Los datos del cambio de contraseña no son válidos.", field: "newPassword" } };
    }
    if (payload["currentPassword"] !== this.password) {
      return { status: 403, body: { message: "La contraseña actual no es correcta." } };
    }
    this.password = next;
    for (const token of this.tokens) if (token !== bearer) this.tokens.delete(token);
    return { status: 204, body: undefined };
  }

  /** Peticiones de modificación enviadas, sin contar las de inicio de sesión ni de lectura. */
  changes() {
    return this.requests.filter(({ method }) => method === "PATCH" || method === "PUT");
  }
}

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

  constructor(private readonly onShow: (input: FakeInput) => void) {}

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

  /** Simula que el usuario escribe un valor y acepta. */
  type(value: string): void {
    this.value = value;
    this.changed.fire(value);
    this.accepted.fire();
  }

  /** Etiqueta y descripción de cada dato de la cuenta, como las ve el usuario. */
  rows(): [string, string | undefined][] {
    return this.items
      .filter((item) => ACCOUNT_LABELS.includes(item.label))
      .map((item) => [item.label, item.description]);
  }
}

let backend: FakeBackend;
let session: AccountSession;
let shown: FakeInput[];
let consumed: number;
let ui: ReturnType<typeof createUi>;
let logIn: ReturnType<typeof vi.fn>;
let consoleSpies: ReturnType<typeof vi.spyOn>[];

function secretsInMemory(): SecretStorageLike {
  const entries = new Map<string, string>();
  return {
    get: async (key) => entries.get(key),
    store: async (key, value) => void entries.set(key, value),
    delete: async (key) => void entries.delete(key),
  };
}

function createUi() {
  return {
    createQuickPick: () => new FakeInput((input) => shown.push(input)),
    createInputBox: () => new FakeInput((input) => shown.push(input)),
    backButton,
    showInformationMessage: vi.fn(async (_message: string) => undefined),
    showWarningMessage: vi.fn(async (_message: string, _options: { modal: true }, ..._items: string[]) => "Descartar"),
    showErrorMessage: vi.fn(async (_message: string, ..._actions: string[]) => undefined as string | undefined),
    withProgress: vi.fn(<T>(_title: string, task: () => Promise<T>) => task()),
  };
}

/** Abre AURA: Modificar cuenta con los componentes reales, como `registerAccountCommands.ts`. */
function openForm(): Promise<void> {
  const client = new AccountClient(ORIGIN, backend.transport);
  return runEditAccount({
    currentToken: () => session.currentToken(),
    me: (token) => client.me(token),
    updateProfile: (token, changes) => client.updateProfile(token, changes),
    changePassword: (token, current, next) => client.changePassword(token, current, next),
    logIn,
    // El doble cubre los dos componentes con una sola clase, como en editAccountForm.test.ts.
    ui: ui as unknown as EditAccountUi,
  });
}

/** Espera a que el formulario muestre el siguiente componente. */
async function next(): Promise<FakeInput> {
  for (let attempt = 0; attempt < 50 && shown.length <= consumed; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(shown.length, "el formulario no ha mostrado el siguiente paso").toBeGreaterThan(consumed);
  return shown[consumed++]!;
}

/** Cierra la lista y espera a que termine el formulario. */
async function close(flow: Promise<void>): Promise<void> {
  (await next()).hide();
  await flow;
}

/** Cambia un dato desde la lista: lo elige y escribe el valor nuevo. */
async function edit(label: string, value: string): Promise<void> {
  (await next()).choose(label);
  (await next()).type(value);
}

/** Recorre los tres pasos del cambio de contraseña desde la lista. */
async function changePasswordTo(current: string, newPassword: string, repeated = newPassword): Promise<FakeInput[]> {
  (await next()).choose("Cambiar contraseña…");
  const steps: FakeInput[] = [];
  for (const value of [current, newPassword, repeated]) {
    const step = await next();
    steps.push(step);
    step.type(value);
  }
  return steps;
}

/** Todo lo que el formulario ha mostrado o escrito: mensajes, títulos, valores, la consola y las rutas. */
function everythingShown(): string {
  const messages = [ui.showInformationMessage, ui.showWarningMessage, ui.showErrorMessage, ui.withProgress]
    .flatMap((spy) => spy.mock.calls.flat().filter((value) => typeof value === "string"));
  const components = shown.flatMap((input) => [
    input.title, input.prompt, input.validationMessage, input.password ? "" : input.value,
    ...input.items.flatMap((item) => [item.label, item.description]),
  ]);
  const console = consoleSpies.flatMap((spy) => spy.mock.calls.flat());
  const urls = backend.requests.map(({ path }) => path);
  return [...messages, ...components, ...console, ...urls].map(String).join("\n");
}

beforeEach(async () => {
  backend = new FakeBackend();
  session = new AccountSession({ api: new AccountClient(ORIGIN, backend.transport), secrets: secretsInMemory(), origin: ORIGIN });
  await session.login(ADA.email, PASSWORD);
  shown = [];
  consumed = 0;
  ui = createUi();
  logIn = vi.fn();
  consoleSpies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("modificación de los datos de la cuenta en el equipo (HU08-T10)", () => {
  it("modifica nombre, apellidos y correo, envía solo lo cambiado, lo guarda e informa del éxito", async () => {
    const flow = openForm();
    await edit("Nombre", "Augusta");
    await edit("Apellidos", "Byron");
    await edit("Correo electrónico", "augusta.byron@example.com");
    (await next()).choose("Guardar cambios");
    const list = await next();

    expect(backend.changes()).toEqual([
      { method: "PATCH", path: "/auth/me", body: { firstName: "Augusta", lastName: "Byron", email: "augusta.byron@example.com" } },
    ]);
    expect(ui.showInformationMessage).toHaveBeenCalledWith("Se han guardado los cambios de tu cuenta.");
    expect(list.rows()).toEqual([["Nombre", "Augusta"], ["Apellidos", "Byron"], ["Correo electrónico", "augusta.byron@example.com"]]);
    list.hide();
    await flow;
    expect(ui.showErrorMessage).not.toHaveBeenCalled();
  });

  it("al volver a abrir el formulario, carga los datos guardados en el backend", async () => {
    let flow = openForm();
    await edit("Apellidos", "Byron");
    (await next()).choose("Guardar cambios");
    await close(flow);

    flow = openForm();
    const list = await next();

    expect(list.rows()).toEqual([["Nombre", "Ada"], ["Apellidos", "Byron"], ["Correo electrónico", ADA.email]]);
    list.hide();
    await flow;
  });

  it("con un correo sin formato válido, lo indica al escribirlo y no envía nada", async () => {
    const flow = openForm();
    (await next()).choose("Correo electrónico");
    const field = await next();
    field.type("ada.example.com");

    expect(field.validationMessage).toBe("Escribe un correo electrónico válido.");
    expect(field.visible).toBe(true);
    field.hide();
    await close(flow);
    expect(backend.changes()).toEqual([]);
    expect(backend.account).toEqual(ADA);
  });

  it.each([
    ["Nombre", "   ", "El nombre no puede estar vacío."],
    ["Apellidos", "", "Los apellidos no pueden estar vacíos."],
    ["Apellidos", "L".repeat(101), "Los apellidos no pueden tener más de 100 caracteres."],
  ])("con un dato no válido en %s, lo indica al escribirlo y no envía nada", async (label, value, message) => {
    const flow = openForm();
    (await next()).choose(label);
    const field = await next();
    field.type(value);

    expect(field.validationMessage).toBe(message);
    expect(field.visible).toBe(true);
    field.hide();
    await close(flow);
    expect(backend.changes()).toEqual([]);
    expect(backend.account).toEqual(ADA);
  });

  it.each([
    ["que el backend no acepta", "ada@example..com", "Revisa el correo: no es válido."],
    ["de otra cuenta", "Grace@Example.com", "Ese correo ya pertenece a otra cuenta. Usa otro."],
  ])("con un correo %s, muestra el error y no aplica ningún cambio", async (_case, email, message) => {
    const flow = openForm();
    await edit("Nombre", "Augusta");
    await edit("Correo electrónico", email);
    (await next()).choose("Guardar cambios");
    const list = await next();

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(backend.account).toEqual(ADA);
    // Los cambios siguen pendientes para corregirlos: no se han dado por guardados.
    expect(list.rows()).toEqual([["Nombre", "Augusta (modificado)"], ["Apellidos", "Lovelace"], ["Correo electrónico", `${email} (modificado)`]]);
    list.hide();
    await flow;
  });

  it("si el backend ya no acepta la sesión al guardar, pide iniciar sesión y no aplica nada", async () => {
    const flow = openForm();
    await edit("Nombre", "Augusta");
    backend.tokens.clear();
    (await next()).choose("Guardar cambios");
    await flow;

    expect(ui.showErrorMessage).toHaveBeenCalledWith("Tu sesión ha caducado. Inicia sesión para modificar tu cuenta.", "Iniciar sesión");
    expect(backend.account).toEqual(ADA);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
  });
});

describe("cambio de la contraseña en el equipo (HU08-T10)", () => {
  it("con la contraseña actual correcta, la cambia en campos ocultos e informa del éxito", async () => {
    const flow = openForm();
    const steps = await changePasswordTo(PASSWORD, NEW_PASSWORD);
    await close(flow);

    expect(steps.map((step) => step.password)).toEqual([true, true, true]);
    expect(backend.changes()).toEqual([
      { method: "PUT", path: "/auth/me/password", body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD } },
    ]);
    expect(backend.password).toBe(NEW_PASSWORD);
    expect(ui.showInformationMessage).toHaveBeenCalledWith("Se ha cambiado la contraseña. Se han cerrado tus otras sesiones.");
    // La sesión de la extensión sigue valiendo después del cambio.
    expect(backend.tokens.has((await session.currentToken())!)).toBe(true);
  });

  it("con la contraseña actual incorrecta, lo indica, vuelve al primer paso vacío y no cambia nada", async () => {
    const flow = openForm();
    await changePasswordTo(WRONG_PASSWORD, NEW_PASSWORD);
    const retry = await next();

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("La contraseña actual no es correcta.");
    expect([retry.step, retry.value, retry.password]).toEqual([1, "", true]);
    expect(backend.password).toBe(PASSWORD);
    expect(await session.currentToken()).toBeDefined();
    retry.hide();
    await close(flow);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
  });

  it.each([
    ["una contraseña nueva que no cumple la política", SHORT_PASSWORD, SHORT_PASSWORD, 2, "La contraseña nueva debe tener entre 12 y 256 caracteres."],
    ["una repetición distinta", NEW_PASSWORD, `${NEW_PASSWORD}-distinta`, 3, "Las contraseñas no coinciden."],
  ])("con %s, lo indica en su paso y no envía nada", async (_case, newPassword, repeated, step, message) => {
    const flow = openForm();
    (await next()).choose("Cambiar contraseña…");
    const values = [PASSWORD, newPassword, repeated].slice(0, step);
    let input = await next();
    for (const [index, value] of values.entries()) {
      if (index > 0) input = await next();
      input.type(value);
    }

    expect(input.step).toBe(step);
    expect(input.validationMessage).toBe(message);
    expect(input.visible).toBe(true);
    input.hide();
    await close(flow);
    expect(backend.changes()).toEqual([]);
    expect(backend.password).toBe(PASSWORD);
  });
});

describe("las contraseñas no aparecen en mensajes ni logs del equipo (HU08-T10, RNF-11)", () => {
  it("ni en los casos de éxito ni en los de error de toda la modificación de la cuenta", async () => {
    const flow = openForm();
    await edit("Correo electrónico", GRACE_EMAIL);
    (await next()).choose("Guardar cambios");
    await edit("Correo electrónico", "augusta.byron@example.com");
    (await next()).choose("Guardar cambios");
    await changePasswordTo(WRONG_PASSWORD, NEW_PASSWORD);
    (await next()).hide();
    await changePasswordTo(PASSWORD, NEW_PASSWORD);
    await close(flow);

    expect(ui.showErrorMessage).toHaveBeenCalledTimes(2);
    expect(ui.showInformationMessage).toHaveBeenCalledTimes(2);
    const written = everythingShown();
    for (const secret of [PASSWORD, NEW_PASSWORD, WRONG_PASSWORD]) {
      expect(written).not.toContain(secret);
    }
  });
});
