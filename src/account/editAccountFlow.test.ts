import type { QuickInputButton, QuickPickItem } from "vscode";
import { describe, expect, it, vi } from "vitest";
import { AccountApiError, type Account } from "./accountClient";
import { runEditAccount, type EditAccountDeps } from "./editAccountFlow";

// Datos inventados: el token no corresponde a ninguna sesión real.
const TOKEN = "token-inventado-de-prueba-0000000000000000000";
const ACCOUNT: Account = { id: "11111111-1111-1111-1111-111111111111", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };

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

/** Doble del QuickPick de VS Code. */
class FakeQuickPick {
  title: string | undefined;
  step: number | undefined;
  totalSteps: number | undefined;
  placeholder: string | undefined;
  buttons: readonly QuickInputButton[] = [];
  ignoreFocusOut = false;
  items: readonly QuickPickItem[] = [];
  selectedItems: readonly QuickPickItem[] = [];
  activeItems: readonly QuickPickItem[] = [];
  canSelectMany = false;
  visible = false;

  private readonly accepted = new Emitter<void>();
  private readonly hidden = new Emitter<void>();
  private readonly triggered = new Emitter<QuickInputButton>();
  readonly onDidAccept = this.accepted.event;
  readonly onDidHide = this.hidden.event;
  readonly onDidTriggerButton = this.triggered.event;

  constructor(private readonly onShow: (pick: FakeQuickPick) => void) {}

  show(): void { this.visible = true; this.onShow(this); }
  hide(): void { if (!this.visible) return; this.visible = false; this.hidden.fire(); }
  dispose(): void { this.visible = false; }

  /** Simula que el usuario elige un elemento por su etiqueta. */
  choose(label: string): void {
    const chosen = this.items.filter((item) => item.label === label);
    this.selectedItems = chosen;
    this.activeItems = chosen;
    this.accepted.fire();
  }

  /** Etiqueta y descripción de cada elemento, como las ve el usuario. */
  rows(): [string, string | undefined][] {
    return this.items.map((item) => [item.label, item.description]);
  }
}

function setup(options: { token?: string | undefined; me?: () => Promise<Account>; errorAction?: string } = {}) {
  const shown: FakeQuickPick[] = [];
  const ui = {
    createQuickPick: () => new FakeQuickPick((pick) => shown.push(pick)),
    showErrorMessage: vi.fn(async (_message: string, ..._actions: string[]) => options.errorAction),
    withProgress: vi.fn(<T>(_title: string, task: () => Promise<T>) => task()),
  };
  const deps = {
    currentToken: vi.fn(async () => ("token" in options ? options.token : TOKEN)),
    me: vi.fn(options.me ?? (async () => ACCOUNT)),
    logIn: vi.fn(),
    ui,
  };

  /** Espera a que el formulario muestre la lista. */
  async function list(): Promise<FakeQuickPick> {
    for (let attempt = 0; attempt < 50 && shown.length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(shown.length, "el formulario no ha mostrado la lista").toBeGreaterThan(0);
    return shown[shown.length - 1]!;
  }

  return { deps, flowDeps: deps as unknown as EditAccountDeps, ui, shown, list };
}

describe("abrir el formulario sin sesión (HU08-T02)", () => {
  it("indica que hay que iniciar sesión, no pide los datos y no muestra el formulario", async () => {
    const { deps, flowDeps, ui, shown } = setup({ token: undefined });

    await runEditAccount(flowDeps);

    expect(ui.showErrorMessage).toHaveBeenCalledWith("Inicia sesión para modificar tu cuenta.", "Iniciar sesión");
    expect(deps.me).not.toHaveBeenCalled();
    expect(shown).toHaveLength(0);
    expect(deps.logIn).not.toHaveBeenCalled();
  });

  it("abre el inicio de sesión si el usuario pulsa Iniciar sesión", async () => {
    const { deps, flowDeps } = setup({ token: undefined, errorAction: "Iniciar sesión" });

    await runEditAccount(flowDeps);

    expect(deps.logIn).toHaveBeenCalledOnce();
  });
});

describe("abrir el formulario con sesión (HU08-T02)", () => {
  it("carga los datos con el token de la sesión mientras muestra el progreso", async () => {
    const { deps, flowDeps, ui, list } = setup();

    const flow = runEditAccount(flowDeps);
    const pick = await list();

    expect(ui.withProgress).toHaveBeenCalledWith("Cargando tu cuenta…", expect.any(Function));
    expect(deps.me).toHaveBeenCalledWith(TOKEN);
    pick.hide();
    await flow;
  });

  it("muestra el nombre, los apellidos y el correo actuales en la lista", async () => {
    const { flowDeps, list } = setup();

    const flow = runEditAccount(flowDeps);
    const pick = await list();

    expect(pick.title).toBe("Modificar cuenta de AURA");
    expect(pick.rows()).toEqual([
      ["Nombre", "Ada"],
      ["Apellidos", "Lovelace"],
      ["Correo electrónico", "ada@example.com"],
    ]);
    pick.hide();
    await flow;
  });

  it("deja la lista abierta al elegir un dato y termina al cerrarla", async () => {
    const { flowDeps, shown, list } = setup();
    let finished = false;

    const flow = runEditAccount(flowDeps).then(() => { finished = true; });
    const pick = await list();
    pick.choose("Apellidos");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(pick.visible).toBe(true);
    expect(shown).toHaveLength(1);
    expect(finished).toBe(false);
    pick.hide();
    await flow;
    expect(finished).toBe(true);
  });
});

describe("fallos al cargar los datos (HU08-T02)", () => {
  const unexpected = "Se ha producido un error inesperado. Inténtalo de nuevo.";

  it("con la sesión caducada, lo indica con Iniciar sesión y no muestra el formulario", async () => {
    const { deps, flowDeps, ui, shown } = setup({
      me: async () => { throw new AccountApiError(401, "La sesión no es válida."); },
      errorAction: "Iniciar sesión",
    });

    await runEditAccount(flowDeps);

    expect(ui.showErrorMessage).toHaveBeenCalledWith("Tu sesión ha caducado. Inicia sesión para modificar tu cuenta.", "Iniciar sesión");
    expect(deps.logIn).toHaveBeenCalledOnce();
    expect(shown).toHaveLength(0);
  });

  it.each([
    ["sin conexión", new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."), "No se pudo conectar con el servidor de cuentas."],
    ["con una respuesta sin los datos esperados", new AccountApiError(0, "El servidor de cuentas ha devuelto una respuesta no válida."), unexpected],
    ["con un error interno", new AccountApiError(500, "El servidor de cuentas ha devuelto un error inesperado."), unexpected],
    ["con otro código", new AccountApiError(404, "La ruta no existe."), unexpected],
    ["con un error desconocido", new Error(`detalle con ${TOKEN}`), unexpected],
  ])("%s, muestra su mensaje y no muestra el formulario", async (_case, error, message) => {
    const { deps, flowDeps, ui, shown } = setup({ me: async () => { throw error; } });

    await runEditAccount(flowDeps);

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message);
    expect(JSON.stringify(ui.showErrorMessage.mock.calls)).not.toContain(TOKEN);
    expect(deps.logIn).not.toHaveBeenCalled();
    expect(shown).toHaveLength(0);
  });
});
