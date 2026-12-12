import type { QuickInputButton, QuickPickItem } from "vscode";
import { describe, expect, it, vi } from "vitest";
import type { RequestHistoryFilter } from "../persistence/requestHistory";
import type { FilterOptions } from "./historyFilter";
import { runHistoryFilter } from "./historyFilterFlow";

const backButton: QuickInputButton = { iconPath: { id: "arrow-left" } as QuickInputButton["iconPath"], tooltip: "Atrás" };

type Listener<T> = (value: T) => void;
class Emitter<T> {
  private listeners: Listener<T>[] = [];
  readonly event = (listener: Listener<T>) => {
    this.listeners.push(listener);
    return { dispose: () => { this.listeners = this.listeners.filter((entry) => entry !== listener); } };
  };
  fire(value: T): void { for (const listener of [...this.listeners]) listener(value); }
}

/** Doble de QuickPick de VS Code. */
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
  choose(label: string): void {
    const chosen = this.items.filter((item) => item.label === label);
    expect(chosen, `no hay ningún elemento «${label}»`).toHaveLength(1);
    this.selectedItems = chosen;
    this.activeItems = chosen;
    this.accepted.fire();
  }
  back(): void { this.triggered.fire(backButton); }
  /** Etiqueta y descripción de cada elemento, sin separadores. */
  rows(): [string, string | undefined][] {
    return this.items.filter((item) => item.label !== "").map((item) => [item.label, item.description]);
  }
}

const options: FilterOptions = {
  providers: [{ id: "groq", name: "Groq" }, { id: "openai", name: "OpenAI" }],
  models: [
    { providerId: "openai", providerName: "OpenAI", model: "gpt-4.1" },
    { providerId: "groq", providerName: "Groq", model: "llama" },
    { providerId: "openai", providerName: "OpenAI", model: "llama" },
    { providerId: "groq", providerName: "Groq", model: "openai/gpt-oss-20b" },
  ],
};

function setup(initial: RequestHistoryFilter = {}) {
  const shown: FakeQuickPick[] = [];
  let consumed = 0;
  let filter = initial;
  const apply = vi.fn((next: RequestHistoryFilter) => { filter = next; });
  const flow = runHistoryFilter({
    ui: { createQuickPick: () => new FakeQuickPick((pick) => shown.push(pick)) as never, backButton },
    options: async () => options,
    current: () => filter,
    apply,
  });
  async function next(): Promise<FakeQuickPick> {
    for (let attempt = 0; attempt < 50 && shown.length <= consumed; attempt++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(shown.length, "la lista de filtros no ha mostrado el siguiente paso").toBeGreaterThan(consumed);
    return shown[consumed++]!;
  }
  async function finished(): Promise<void> {
    await flow;
    expect(shown.length, "la lista de filtros ha mostrado un paso de más").toBe(consumed);
  }
  return { next, finished, apply };
}

const allValues: [string, string][] = [["Proveedor", "Todos"], ["Modelo", "Todos"], ["Datos sensibles", "Con y sin datos sensibles"]];

describe("lista de filtros del historial (HU11-T04)", () => {
  it("muestra los tres filtros con su valor actual y Quitar filtros", async () => {
    const { next, finished, apply } = setup();

    const menu = await next();
    expect(menu.title).toBe("Filtrar historial");
    expect(menu.rows()).toEqual([...allValues, ["Quitar filtros", undefined]]);
    menu.hide();
    await finished();
    expect(apply).not.toHaveBeenCalled();
  });

  it("muestra el valor de los filtros activos, con el nombre del proveedor", async () => {
    const { next, finished } = setup({ providerId: "openai", model: "gpt-4.1", hasDetections: false });

    const menu = await next();
    expect(menu.rows().slice(0, 3)).toEqual([["Proveedor", "OpenAI"], ["Modelo", "gpt-4.1"], ["Datos sensibles", "Sin datos sensibles"]]);
    menu.hide();
    await finished();
  });

  it("combina los tres filtros, aplicando cada uno al elegirlo y volviendo a la lista", async () => {
    const { next, finished, apply } = setup();

    (await next()).choose("Proveedor");
    const providers = await next();
    expect(providers.title).toBe("Proveedor");
    expect(providers.buttons).toContain(backButton);
    expect(providers.rows()).toEqual([["Todos", undefined], ["Groq", undefined], ["OpenAI", undefined]]);
    providers.choose("OpenAI");

    const menu = await next();
    expect(apply).toHaveBeenLastCalledWith({ providerId: "openai" });
    expect(menu.rows()[0]).toEqual(["Proveedor", "OpenAI"]);
    menu.choose("Modelo");
    const models = await next();
    expect(models.rows()).toEqual([["Todos", undefined], ["gpt-4.1", undefined], ["llama", undefined]]);
    models.choose("gpt-4.1");

    const third = await next();
    expect(apply).toHaveBeenLastCalledWith({ providerId: "openai", model: "gpt-4.1" });
    third.choose("Datos sensibles");
    const detections = await next();
    expect(detections.rows()).toEqual([["Con y sin datos sensibles", undefined], ["Con datos sensibles", undefined], ["Sin datos sensibles", undefined]]);
    detections.choose("Con datos sensibles");

    const last = await next();
    expect(apply).toHaveBeenLastCalledWith({ providerId: "openai", model: "gpt-4.1", hasDetections: true });
    expect(last.rows().slice(0, 3)).toEqual([["Proveedor", "OpenAI"], ["Modelo", "gpt-4.1"], ["Datos sensibles", "Con datos sensibles"]]);
    last.hide();
    await finished();
  });

  it("sin proveedor elegido, muestra cada modelo una vez con sus proveedores", async () => {
    const { next, finished, apply } = setup();

    (await next()).choose("Modelo");
    const models = await next();
    expect(models.rows()).toEqual([["Todos", undefined], ["gpt-4.1", "OpenAI"], ["llama", "Groq, OpenAI"], ["openai/gpt-oss-20b", "Groq"]]);
    models.choose("llama");
    const menu = await next();
    expect(apply).toHaveBeenLastCalledWith({ model: "llama" });
    menu.hide();
    await finished();
  });

  it.each([
    ["no es suyo, el modelo vuelve a Todos", { model: "openai/gpt-oss-20b" }, { providerId: "openai" }],
    ["es suyo, el modelo se mantiene", { model: "llama" }, { providerId: "openai", model: "llama" }],
  ])("al elegir un proveedor, si el modelo elegido %s", async (_case, initial, applied) => {
    const { next, finished, apply } = setup(initial);

    (await next()).choose("Proveedor");
    (await next()).choose("OpenAI");
    const menu = await next();
    expect(apply).toHaveBeenLastCalledWith(applied);
    menu.hide();
    await finished();
  });

  it.each([
    ["Proveedor", "Todos", { providerId: "openai", hasDetections: true }, { hasDetections: true }],
    ["Modelo", "Todos", { model: "llama", hasDetections: true }, { hasDetections: true }],
    ["Datos sensibles", "Con y sin datos sensibles", { model: "llama", hasDetections: true }, { model: "llama" }],
    ["Datos sensibles", "Sin datos sensibles", {}, { hasDetections: false }],
  ])("en %s, «%s» aplica el filtro que corresponde", async (filterName, option, initial, applied) => {
    const { next, finished, apply } = setup(initial);

    (await next()).choose(filterName);
    (await next()).choose(option);
    const menu = await next();
    expect(apply).toHaveBeenLastCalledWith(applied);
    menu.hide();
    await finished();
  });

  it("Atrás vuelve a la lista sin cambiar el filtro", async () => {
    const { next, finished, apply } = setup({ providerId: "groq" });

    (await next()).choose("Proveedor");
    (await next()).back();
    const menu = await next();
    expect(menu.rows()[0]).toEqual(["Proveedor", "Groq"]);
    menu.hide();
    await finished();
    expect(apply).not.toHaveBeenCalled();
  });

  it("Esc en las opciones de un filtro cierra la lista sin cambiar nada", async () => {
    const { next, finished, apply } = setup();

    (await next()).choose("Datos sensibles");
    (await next()).hide();
    await finished();
    expect(apply).not.toHaveBeenCalled();
  });

  it("Quitar filtros los quita todos y cierra la lista", async () => {
    const { next, finished, apply } = setup({ providerId: "openai", model: "gpt-4.1", hasDetections: true });

    (await next()).choose("Quitar filtros");
    await finished();
    expect(apply).toHaveBeenCalledExactlyOnceWith({});
  });
});
