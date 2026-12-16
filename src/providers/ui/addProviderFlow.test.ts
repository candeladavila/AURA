import type { QuickInputButton, QuickPickItem } from "vscode";
import { describe, expect, it, vi } from "vitest";
import type { CatalogEntry, ConnectionResult, ProviderView } from "../providersService";
import { checkableProviders } from "../connectivityAdapter";
import { runAddProvider, type AddProviderDeps } from "./addProviderFlow";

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

function setup(options: {
  configured?: ProviderView[];
  results?: ConnectionResult[];
  errorAction?: string;
  catalog?: CatalogEntry[];
  checkableProviders?: readonly string[];
} = {}) {
  const shown: FakeInput[] = [];
  let consumed = 0;
  const results = [...(options.results ?? [{ ok: true }])];
  const service = {
    listCatalog: vi.fn(async () => options.catalog ?? catalog),
    listProviders: vi.fn(async () => options.configured ?? []),
    addProvider: vi.fn(async (_id: string, _models: string[], _key: string): Promise<ConnectionResult> => results.shift() ?? { ok: true }),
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
  const deps = { service, ui, checkableProviders: options.checkableProviders ?? ["openai"], onChanged } as unknown as AddProviderDeps;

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

describe("alta de proveedor", () => {
  it("ofrece la suscripción de ChatGPT junto a OpenAI y abre el consentimiento sin pedir clave", async () => {
    const { deps, service, next, shown } = setup();
    const connect = vi.fn(async () => {});
    const withSubscription = { ...deps, chatGpt: { canConnect: async () => true, connect } };
    const done = runAddProvider(withSubscription);

    const picker = await next();
    expect(picker.items.map(({ label }) => label)).toEqual(["OpenAI", "Suscripción ChatGPT"]);
    picker.choose("Suscripción ChatGPT");
    await done;

    expect(connect).toHaveBeenCalledOnce();
    expect(service.addProvider).not.toHaveBeenCalled();
    expect(shown).toHaveLength(1);
  });

  it("permite añadir la suscripción aunque no queden proveedores de API Key", async () => {
    const { deps, next } = setup({ checkableProviders: [] });
    const connect = vi.fn(async () => {});
    const withSubscription = { ...deps, chatGpt: { canConnect: async () => true, connect } };
    const done = runAddProvider(withSubscription);

    const picker = await next();
    expect(picker.items.map(({ label }) => label)).toEqual(["Suscripción ChatGPT"]);
    picker.choose("Suscripción ChatGPT");
    await done;
    expect(connect).toHaveBeenCalledOnce();
  });

  it("deja el alta de API Key disponible si la suscripción no se puede conectar", async () => {
    const { deps, next } = setup();
    const connect = vi.fn(async () => {});
    const withSubscription = { ...deps, chatGpt: { canConnect: async () => false, connect } };
    const done = runAddProvider(withSubscription);

    const picker = await next();
    expect(picker.items.map(({ label }) => label)).toEqual(["OpenAI"]);
    picker.hide();
    await done;
    expect(connect).not.toHaveBeenCalled();
  });

  it("ofrece los cinco proveedores cuando el adaptador anuncia que puede comprobarlos", async () => {
    const entries = [
      ...catalog,
      { id: "groq", name: "Groq", models: ["openai/gpt-oss-20b"] },
      { id: "deepseek", name: "DeepSeek", models: ["deepseek-flash"] },
    ];
    const { deps, next, service } = setup({ catalog: entries, checkableProviders });
    const done = runAddProvider(deps);

    const providerPicker = await next();
    expect(providerPicker.items.map(({ label }) => label)).toEqual(["OpenAI", "Anthropic", "Gemini", "Groq", "DeepSeek"]);
    providerPicker.choose("DeepSeek");
    (await next()).choose("deepseek-flash");
    const keyInput = await next();
    expect(keyInput.password).toBe(true);
    keyInput.type(fakeKey);
    await done;

    expect(service.addProvider).toHaveBeenCalledExactlyOnceWith("deepseek", ["deepseek-flash"], fakeKey);
  });

  it("ofrece solo los proveedores del catálogo que se pueden comprobar y no están configurados", async () => {
    const { deps, next } = setup();
    void runAddProvider(deps);

    const step1 = await next();

    expect(step1.kind).toBe("quickPick");
    expect(step1.items.map((item) => item.label)).toEqual(["OpenAI"]);
  });

  it("informa de la cuenta y la facturación antes de pedir la clave y comprobar la conexión", async () => {
    const { deps, service, next } = setup({ checkableProviders });
    const done = runAddProvider(deps);
    const picker = await next();

    expect(picker.items).toEqual([
      expect.objectContaining({ label: "OpenAI", detail: expect.stringContaining("OpenAI Platform") }),
      expect.objectContaining({ label: "Anthropic", detail: expect.stringContaining("Claude Console") }),
      expect.objectContaining({ label: "Gemini", detail: expect.stringContaining("proyecto de Google Cloud") }),
    ]);
    expect(service.addProvider).not.toHaveBeenCalled();
    picker.hide();
    await done;
  });

  it("avisa y no muestra ningún paso si no quedan proveedores por configurar", async () => {
    const configured: ProviderView = { id: "openai", name: "OpenAI", models: ["gpt-4.1"], status: "valid" };
    const { deps, ui, shown } = setup({ configured: [configured] });

    await runAddProvider(deps);

    expect(shown).toHaveLength(0);
    expect(ui.showInformationMessage).toHaveBeenCalledWith("Ya están configurados todos los proveedores disponibles.");
  });

  it("recorre los tres pasos y guarda el proveedor tras comprobar la clave", async () => {
    const { deps, service, ui, onChanged, next } = setup();
    const done = runAddProvider(deps);

    const step1 = await next();
    expect(step1).toMatchObject({ title: "Añadir proveedor", step: 1, totalSteps: 3 });
    step1.choose("OpenAI");

    const step2 = await next();
    expect(step2).toMatchObject({ kind: "quickPick", title: "Añadir OpenAI", step: 2, totalSteps: 3, canSelectMany: true });
    expect(step2.selectedLabels()).toEqual(["gpt-4.1", "gpt-4.1-mini"]);
    step2.choose("gpt-4.1-mini");

    const step3 = await next();
    expect(step3).toMatchObject({ kind: "inputBox", title: "Añadir OpenAI", step: 3, totalSteps: 3, password: true, ignoreFocusOut: true, value: "" });
    expect(step3.prompt).toBe("Pega la API Key de OpenAI. Se guardará cifrada en el almacén seguro del sistema.");
    step3.type(fakeKey);
    await done;

    expect(ui.withProgress).toHaveBeenCalledWith("Comprobando la conexión con OpenAI…", expect.any(Function));
    expect(service.addProvider).toHaveBeenCalledExactlyOnceWith("openai", ["gpt-4.1-mini"], fakeKey);
    expect(ui.showInformationMessage).toHaveBeenCalledWith("OpenAI se ha añadido y la conexión es correcta.");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("muestra el botón Atrás solo en los pasos 2 y 3", async () => {
    const { deps, ui, next } = setup();
    void runAddProvider(deps);

    const step1 = await next();
    expect(step1.buttons).toEqual([]);
    step1.choose("OpenAI");
    const step2 = await next();
    expect(step2.buttons).toEqual([ui.backButton]);
    step2.accept();
    const step3 = await next();
    expect(step3.buttons).toEqual([ui.backButton]);
  });

  it("vuelve del paso 2 al paso 1 conservando el proveedor elegido", async () => {
    const { deps, next } = setup();
    void runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).back();

    const step1 = await next();
    expect(step1.step).toBe(1);
    expect(step1.activeItems.map((item) => item.label)).toEqual(["OpenAI"]);
  });

  it("vuelve del paso 3 al paso 2 conservando los modelos elegidos y sin conservar la clave", async () => {
    const { deps, service, next } = setup();
    const done = runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).choose("gpt-4.1");
    const step3 = await next();
    step3.value = fakeKey;
    step3.back();

    const step2 = await next();
    expect(step2.step).toBe(2);
    expect(step2.selectedLabels()).toEqual(["gpt-4.1"]);
    step2.accept();

    const step3Again = await next();
    expect(step3Again.value).toBe("");
    step3Again.type(fakeKey);
    await done;

    expect(service.addProvider).toHaveBeenCalledExactlyOnceWith("openai", ["gpt-4.1"], fakeKey);
  });

  it.each([1, 2, 3])("Esc en el paso %i cancela sin llamar al servicio ni mostrar mensajes", async (stepToCancel) => {
    const { deps, service, ui, onChanged, next } = setup();
    const done = runAddProvider(deps);

    for (let step = 1; step < stepToCancel; step++) {
      const input = await next();
      if (step === 1) input.choose("OpenAI");
      else input.accept();
    }
    (await next()).hide();
    await done;

    expect(service.addProvider).not.toHaveBeenCalled();
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(ui.showErrorMessage).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("no avanza del paso 2 sin ningún modelo seleccionado", async () => {
    const { deps, next, shown } = setup();
    void runAddProvider(deps);

    (await next()).choose("OpenAI");
    const step2 = await next();
    step2.choose();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(step2.placeholder).toBe("Selecciona al menos un modelo.");
    expect(shown).toHaveLength(2);
  });

  it("no acepta una API Key vacía ni formada solo por espacios", async () => {
    const { deps, service, next, shown } = setup();
    void runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).accept();
    const step3 = await next();
    step3.type("   ");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(step3.validationMessage).toBe("La API Key no puede estar vacía.");
    expect(shown).toHaveLength(3);
    expect(service.addProvider).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid-key", "OpenAI ha rechazado la API Key. Comprueba que es correcta y que sigue activa.", "Volver a introducir la API Key"],
    ["network", "No se pudo conectar con OpenAI. Comprueba tu conexión a internet.", "Reintentar"],
    ["timeout", "OpenAI no ha respondido a tiempo. Inténtalo de nuevo más tarde.", "Reintentar"],
    ["provider-error", "OpenAI ha devuelto un error inesperado. Inténtalo de nuevo más tarde.", "Reintentar"],
  ] as const)("si la comprobación falla por %s, informa del motivo y no guarda nada", async (reason, message, action) => {
    const { deps, ui, onChanged, next } = setup({ results: [{ ok: false, reason }] });
    const done = runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).accept();
    (await next()).type(fakeKey);
    await done;

    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(message, action);
    expect(ui.showInformationMessage).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("al volver a introducir la clave tras un fallo, conserva el proveedor y los modelos y el campo empieza vacío", async () => {
    const { deps, service, next, onChanged } = setup({
      results: [{ ok: false, reason: "invalid-key" }, { ok: true }],
      errorAction: "Volver a introducir la API Key",
    });
    const done = runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).choose("gpt-4.1");
    (await next()).type(fakeKey);

    const retry = await next();
    expect(retry).toMatchObject({ kind: "inputBox", step: 3, value: "" });
    retry.type("sk-test-FAKE-otra-clave-000000c3d4");
    await done;

    expect(service.addProvider).toHaveBeenLastCalledWith("openai", ["gpt-4.1"], "sk-test-FAKE-otra-clave-000000c3d4");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("libera los componentes de cada paso al terminar", async () => {
    const { deps, next, shown } = setup();
    const done = runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).accept();
    (await next()).type(fakeKey);
    await done;

    expect(shown.every((input) => input.disposed)).toBe(true);
  });
});

describe("errores del servicio en el alta", () => {
  it("si falla la carga del catálogo, informa con un mensaje genérico y no muestra ningún paso", async () => {
    const { deps, service, ui, shown } = setup();
    service.listCatalog.mockRejectedValueOnce(new Error(fakeKey));

    await expect(runAddProvider(deps)).resolves.toBeUndefined();

    expect(shown).toHaveLength(0);
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith("Se ha producido un error inesperado. Inténtalo de nuevo.");
  });

  it("si el almacén seguro falla al guardar, informa y termina sin refrescar la lista", async () => {
    const { deps, service, ui, onChanged, next } = setup();
    const unavailable = new Error("No se puede acceder al almacén seguro del sistema.");
    unavailable.name = "CredentialStoreUnavailableError";
    service.addProvider.mockRejectedValueOnce(unavailable);
    const done = runAddProvider(deps);

    (await next()).choose("OpenAI");
    (await next()).accept();
    (await next()).type(fakeKey);

    await expect(done).resolves.toBeUndefined();
    expect(ui.showErrorMessage).toHaveBeenCalledExactlyOnceWith(
      "No se puede acceder al almacén seguro del sistema. La API Key no se ha guardado.",
    );
    expect(onChanged).not.toHaveBeenCalled();
  });
});
