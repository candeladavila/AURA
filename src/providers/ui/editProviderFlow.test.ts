import type { QuickInputButton, QuickPickItem } from "vscode";
import { describe, expect, it, vi } from "vitest";
import type { CatalogEntry, ConnectionResult, ProviderView } from "../providersService";
import { runEditProvider, type EditProviderDeps } from "./editProviderFlow";

const fakeKey = "sk-test-FAKE-000000000000a1b2";
const backButton: QuickInputButton = { iconPath: { id: "arrow-left" } as QuickInputButton["iconPath"], tooltip: "Atrás" };

const catalog: CatalogEntry[] = [
  { id: "openai", name: "OpenAI", models: ["gpt-4.1", "gpt-4.1-mini"] },
  { id: "anthropic", name: "Anthropic", models: ["modelo-a"] },
  { id: "gemini", name: "Gemini", models: ["modelo-g"] },
];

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
  // QuickPick
  items: readonly QuickPickItem[] = [];
  selectedItems: readonly QuickPickItem[] = [];
  activeItems: readonly QuickPickItem[] = [];
  canSelectMany = false;
  // InputBox
  value = "";
  password = false;
  validationMessage: string | undefined;
  disposed = false;

  private readonly accepted = new Emitter<void>();
  private readonly hidden = new Emitter<void>();
  private readonly triggered = new Emitter<QuickInputButton>();
  private readonly changed = new Emitter<string>();
  readonly onDidAccept = this.accepted.event;
  readonly onDidHide = this.hidden.event;
  readonly onDidTriggerButton = this.triggered.event;
  readonly onDidChangeValue = this.changed.event;

  constructor(readonly kind: "quickPick" | "inputBox", private readonly onShow: (input: FakeInput) => void) {}

  show(): void { this.onShow(this); }
  hide(): void { this.hidden.fire(); }
  dispose(): void { this.disposed = true; }

  /** Simula que el usuario elige elementos por su etiqueta y acepta. */
  choose(...labels: string[]): void {
    const chosen = this.items.filter((item) => labels.includes(item.label));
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

  accept(): void { this.accepted.fire(); }
  back(): void { this.triggered.fire(backButton); }
  selectedLabels(): string[] { return this.selectedItems.map((item) => item.label); }
}


const newKey = "sk-test-FAKE-nueva-clave-0000c3d4";

const openai: ProviderView = {
  id: "openai",
  name: "OpenAI",
  models: ["gpt-4.1"],
  status: "valid",
  maskedApiKey: "••••••••a1b2",
};

function setup(options: { provider?: ProviderView; results?: ConnectionResult[]; errorAction?: string } = {}) {
  const shown: FakeInput[] = [];
  let consumed = 0;
  const results = [...(options.results ?? [{ ok: true }])];
  const service = {
    listCatalog: vi.fn(async () => catalog),
    listProviders: vi.fn(async () => [options.provider ?? openai]),
    updateApiKey: vi.fn(async (_id: string, _key: string): Promise<ConnectionResult> => results.shift() ?? { ok: true }),
    updateModels: vi.fn(async (_id: string, _models: string[]) => undefined),
  };
  const ui = {
    createQuickPick: () => new FakeInput("quickPick", (input) => shown.push(input)),
    createInputBox: () => new FakeInput("inputBox", (input) => shown.push(input)),
    backButton,
    showInformationMessage: vi.fn(async (_message: string) => undefined),
    showErrorMessage: vi.fn(async (_message: string, ..._actions: string[]) => options.errorAction),
    withProgress: vi.fn(<T>(_title: string, task: () => Promise<T>) => task()),
  };
  const onChanged = vi.fn();
  const deps = { service, ui, onChanged } as unknown as EditProviderDeps;

  /** Espera a que el flujo muestre el siguiente paso. */
  async function next(): Promise<FakeInput> {
    for (let attempt = 0; attempt < 50 && shown.length <= consumed; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(shown.length, "el flujo no ha mostrado el siguiente paso").toBeGreaterThan(consumed);
    return shown[consumed++]!;
  }

  return { deps, service, ui, onChanged, next, shown };
}

describe("edición de proveedor", () => {
  it("ofrece cambiar la API Key o los modelos, sin botón Atrás en el menú", async () => {
    const { deps, next } = setup();
    void runEditProvider(deps, "openai");

    const menu = await next();

    expect(menu).toMatchObject({ kind: "quickPick", title: "Editar OpenAI", step: 1, totalSteps: 2, buttons: [] });
    expect(menu.items.map((item) => item.label)).toEqual(["Cambiar la API Key", "Cambiar los modelos"]);
  });

  it("cambia la API Key tras comprobarla y muestra solo el final de la clave actual", async () => {
    const { deps, service, ui, onChanged, next } = setup();
    const done = runEditProvider(deps, "openai");

    (await next()).choose("Cambiar la API Key");
    const keyStep = await next();
    expect(keyStep).toMatchObject({
      kind: "inputBox", title: "Editar OpenAI", step: 2, totalSteps: 2,
      password: true, ignoreFocusOut: true, value: "", buttons: [backButton],
    });
    expect(keyStep.prompt).toBe("La clave actual termina en a1b2 (••••••••a1b2). La nueva clave la sustituirá.");
    keyStep.type(newKey);
    await done;

    expect(ui.withProgress).toHaveBeenCalledWith("Comprobando la conexión con OpenAI…", expect.any(Function));
    expect(service.updateApiKey).toHaveBeenCalledExactlyOnceWith("openai", newKey);
    expect(ui.showInformationMessage).toHaveBeenCalledWith("Se ha actualizado la API Key de OpenAI.");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("no revela ningún carácter de la clave actual si su versión enmascarada no los muestra", async () => {
    const { deps, next } = setup({ provider: { ...openai, maskedApiKey: "••••••••" } });
    void runEditProvider(deps, "openai");

    (await next()).choose("Cambiar la API Key");

    expect((await next()).prompt).toBe("Ya hay una API Key guardada (••••••••). La nueva clave la sustituirá.");
  });

  it("si la nueva clave falla, conserva la anterior, informa del motivo y permite volver a introducirla vacía", async () => {
    const { deps, service, ui, onChanged, next } = setup({
      results: [{ ok: false, reason: "invalid-key" }, { ok: true }],
      errorAction: "Volver a introducir la API Key",
    });
    const done = runEditProvider(deps, "openai");

    (await next()).choose("Cambiar la API Key");
    (await next()).type(newKey);
    const retry = await next();
    expect(retry).toMatchObject({ kind: "inputBox", step: 2, value: "" });
    retry.type("sk-test-FAKE-tercera-clave-00e5f6");
    await done;

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "OpenAI ha rechazado la API Key. Comprueba que es correcta y que sigue activa.",
      "Volver a introducir la API Key",
    );
    expect(service.updateApiKey).toHaveBeenCalledTimes(2);
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("si la nueva clave falla y el usuario no reintenta, termina sin refrescar la lista", async () => {
    const { deps, ui, onChanged, next } = setup({ results: [{ ok: false, reason: "network" }] });
    const done = runEditProvider(deps, "openai");

    (await next()).choose("Cambiar la API Key");
    (await next()).type(newKey);
    await done;

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "No se pudo conectar con OpenAI. Comprueba tu conexión a internet.",
      "Reintentar",
    );
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("no acepta una API Key vacía", async () => {
    const { deps, service, next, shown } = setup();
    void runEditProvider(deps, "openai");

    (await next()).choose("Cambiar la API Key");
    const keyStep = await next();
    keyStep.type("  ");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(keyStep.validationMessage).toBe("La API Key no puede estar vacía.");
    expect(shown).toHaveLength(2);
    expect(service.updateApiKey).not.toHaveBeenCalled();
  });

  it("cambia los modelos partiendo de los actuales y sin volver a comprobar la conexión", async () => {
    const { deps, service, ui, onChanged, next } = setup();
    const done = runEditProvider(deps, "openai");

    (await next()).choose("Cambiar los modelos");
    const modelsStep = await next();
    expect(modelsStep).toMatchObject({
      kind: "quickPick", title: "Editar OpenAI", step: 2, totalSteps: 2, canSelectMany: true, buttons: [backButton],
    });
    expect(modelsStep.items.map((item) => item.label)).toEqual(["gpt-4.1", "gpt-4.1-mini"]);
    expect(modelsStep.selectedLabels()).toEqual(["gpt-4.1"]);
    modelsStep.choose("gpt-4.1", "gpt-4.1-mini");
    await done;

    expect(service.updateModels).toHaveBeenCalledExactlyOnceWith("openai", ["gpt-4.1", "gpt-4.1-mini"]);
    expect(service.updateApiKey).not.toHaveBeenCalled();
    expect(ui.showInformationMessage).toHaveBeenCalledWith("Se han actualizado los modelos de OpenAI.");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("no guarda los modelos si no hay ninguno seleccionado", async () => {
    const { deps, service, next, shown } = setup();
    void runEditProvider(deps, "openai");

    (await next()).choose("Cambiar los modelos");
    const modelsStep = await next();
    modelsStep.choose();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(modelsStep.placeholder).toBe("Selecciona al menos un modelo.");
    expect(shown).toHaveLength(2);
    expect(service.updateModels).not.toHaveBeenCalled();
  });

  it.each(["Cambiar la API Key", "Cambiar los modelos"])(
    "Atrás desde «%s» vuelve al menú conservando la opción elegida",
    async (option) => {
      const { deps, next } = setup();
      void runEditProvider(deps, "openai");

      (await next()).choose(option);
      (await next()).back();

      const menu = await next();
      expect(menu.step).toBe(1);
      expect(menu.activeItems.map((item) => item.label)).toEqual([option]);
    },
  );

  it("al volver al cambio de clave desde el menú, el campo empieza vacío", async () => {
    const { deps, next } = setup();
    void runEditProvider(deps, "openai");

    (await next()).choose("Cambiar la API Key");
    const keyStep = await next();
    keyStep.value = newKey;
    keyStep.back();
    (await next()).choose("Cambiar la API Key");

    expect((await next()).value).toBe("");
  });

  it("al volver a los modelos desde el menú, conserva los que ya se habían marcado", async () => {
    const { deps, next } = setup();
    void runEditProvider(deps, "openai");

    (await next()).choose("Cambiar los modelos");
    const modelsStep = await next();
    modelsStep.selectedItems = modelsStep.items.filter((item) => item.label === "gpt-4.1-mini");
    modelsStep.back();
    (await next()).choose("Cambiar los modelos");

    expect((await next()).selectedLabels()).toEqual(["gpt-4.1-mini"]);
  });

  it.each([
    ["el menú", [] as string[]],
    ["el cambio de clave", ["Cambiar la API Key"]],
    ["el cambio de modelos", ["Cambiar los modelos"]],
  ])("Esc en %s cancela sin llamar al servicio ni mostrar mensajes", async (_name, choices) => {
    const { deps, service, ui, onChanged, next } = setup();
    const done = runEditProvider(deps, "openai");

    for (const choice of choices) (await next()).choose(choice);
    (await next()).hide();
    await done;

    expect(service.updateApiKey).not.toHaveBeenCalled();
    expect(service.updateModels).not.toHaveBeenCalled();
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(ui.showErrorMessage).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("si el proveedor no tiene API Key, pide directamente una nueva sin menú ni botón Atrás", async () => {
    const { maskedApiKey: _omitted, ...withoutKey } = openai;
    const { deps, service, next } = setup({ provider: withoutKey });
    const done = runEditProvider(deps, "openai");

    const keyStep = await next();
    expect(keyStep).toMatchObject({ kind: "inputBox", title: "Editar OpenAI", buttons: [], password: true });
    expect(keyStep.prompt).toBe("Pega la API Key de OpenAI.");
    keyStep.type(newKey);
    await done;

    expect(service.updateApiKey).toHaveBeenCalledExactlyOnceWith("openai", newKey);
  });

  it("libera los componentes de cada paso al terminar", async () => {
    const { deps, next, shown } = setup();
    const done = runEditProvider(deps, "openai");

    (await next()).choose("Cambiar los modelos");
    (await next()).accept();
    await done;

    expect(shown.every((input) => input.disposed)).toBe(true);
  });
});

describe("errores del servicio en la edición", () => {
  it("si falla la carga del proveedor, informa con un mensaje genérico y no muestra ningún paso", async () => {
    const { deps, service, ui, shown } = setup();
    service.listProviders.mockRejectedValueOnce(new Error("fallo al leer"));

    await expect(runEditProvider(deps, "openai")).resolves.toBeUndefined();

    expect(shown).toHaveLength(0);
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("Se ha producido un error inesperado. Inténtalo de nuevo.");
  });

  it("si falla el guardado de los modelos, informa sin el detalle del error y no refresca la lista", async () => {
    const { deps, service, ui, onChanged, next } = setup();
    service.updateModels.mockRejectedValueOnce(new Error(`fallo con ${fakeKey}`));
    const done = runEditProvider(deps, "openai");

    (await next()).choose("Cambiar los modelos");
    (await next()).accept();

    await expect(done).resolves.toBeUndefined();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("Se ha producido un error inesperado. Inténtalo de nuevo.");
    expect(onChanged).not.toHaveBeenCalled();
  });
});
