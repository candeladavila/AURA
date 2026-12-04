import { describe, expect, it, vi } from "vitest";
import type { ProviderView } from "../providersService";
import type { ProviderItem } from "./providerItem";
import { registerProvidersView, type ProvidersViewDeps, type ProvidersViewHost } from "./providersView";

const openai: ProviderView = {
  id: "openai",
  name: "OpenAI",
  models: ["gpt-4.1"],
  status: "valid",
  maskedApiKey: "••••••••a1b2",
};

interface RegisteredTree {
  getChildren(element?: ProviderItem): Promise<ProviderItem[]> | ProviderItem[];
  getTreeItem(element: ProviderItem): unknown;
  onDidChangeTreeData?: (listener: () => void) => { dispose(): void };
}

function setup(extra: Record<string, unknown> = {}) {
  const commands = new Map<string, (...args: unknown[]) => unknown>();
  const trees = new Map<string, RegisteredTree>();
  const context = new Map<string, boolean>();
  const flowUi = { marker: "flow-ui" };
  const host = {
    createTreeView: vi.fn((viewId: string, options: { treeDataProvider: RegisteredTree }) => {
      trees.set(viewId, options.treeDataProvider);
      return { dispose: vi.fn() };
    }),
    registerCommand: vi.fn((command: string, callback: (...args: unknown[]) => unknown) => {
      commands.set(command, callback);
      return { dispose: vi.fn() };
    }),
    setContext: vi.fn(async (key: string, value: boolean) => { context.set(key, value); }),
    withViewProgress: vi.fn((task: () => Promise<unknown>) => task()),
    toTreeItem: vi.fn((item: ProviderItem) => ({ converted: item.id })),
    flowUi,
  };
  const service = { listProviders: vi.fn(async () => [openai]) };
  const flows = {
    add: vi.fn(async (_deps: { onChanged(): void; checkableProviders: readonly string[] }) => undefined),
    edit: vi.fn(async (_deps: { onChanged(): void }, _id: string) => undefined),
    delete: vi.fn(async (_deps: { onChanged(): void; ui: { withProgress(title: string, task: () => Promise<unknown>): PromiseLike<unknown> } }, _id: string) => undefined),
    testConnection: vi.fn(async (_deps: { onChanged(): void; editApiKey(id: string): Promise<void> }, _id: string) => undefined),
  };
  const deps = { service, checkableProviders: ["openai"], flows, ...extra } as unknown as ProvidersViewDeps;
  const disposables = registerProvidersView(host as unknown as ProvidersViewHost, deps);
  const tree = () => {
    expect(trees.has("aura.providers"), "la vista aura.providers no está registrada").toBe(true);
    return trees.get("aura.providers")!;
  };
  const run = (command: string, ...args: unknown[]) => {
    expect(commands.has(command), `el comando ${command} no está registrado`).toBe(true);
    return commands.get(command)!(...args);
  };
  return { host, service, flows, flowUi, context, commands, disposables, tree, run };
}

function changeCounter(tree: RegisteredTree) {
  const listener = vi.fn();
  tree.onDidChangeTreeData?.(listener);
  return listener;
}

describe("vista de proveedores en VS Code", () => {
  it("registra la vista aura.providers y sus cinco comandos", () => {
    const { host, commands, disposables } = setup();

    expect(host.createTreeView).toHaveBeenCalledWith("aura.providers", expect.objectContaining({ treeDataProvider: expect.anything() }));
    expect([...commands.keys()].sort()).toEqual([
      "aura.providers.add",
      "aura.providers.delete",
      "aura.providers.edit",
      "aura.providers.refresh",
      "aura.providers.testConnection",
    ]);
    expect(disposables).toHaveLength(6);
  });

  it("muestra en la vista los proveedores con la clave enmascarada y actualiza los estados", async () => {
    const { tree, context } = setup();

    const items = await tree().getChildren();

    expect(items.map(({ id, description }) => ({ id, description }))).toEqual([{ id: "openai", description: "••••••••a1b2" }]);
    expect(context.get("aura.providers.empty")).toBe(false);
    expect(context.get("aura.providers.loadError")).toBe(false);
  });

  it("carga la lista con la barra de progreso de la vista", async () => {
    const { tree, host, service } = setup();

    await tree().getChildren();

    expect(host.withViewProgress).toHaveBeenCalledOnce();
    expect(service.listProviders).toHaveBeenCalledOnce();
  });

  it("la lista no tiene niveles: un proveedor no tiene hijos", async () => {
    const { tree, service } = setup();
    const [item] = await tree().getChildren();

    expect(await tree().getChildren(item)).toEqual([]);
    expect(service.listProviders).toHaveBeenCalledOnce();
  });

  it("convierte cada elemento con el adaptador de VS Code", async () => {
    const { tree, host } = setup();
    const [item] = await tree().getChildren();

    expect(tree().getTreeItem(item!)).toEqual({ converted: "openai" });
    expect(host.toTreeItem).toHaveBeenCalledWith(item);
  });

  it("el comando Actualizar refresca la vista", () => {
    const { tree, run } = setup();
    const changed = changeCounter(tree());

    run("aura.providers.refresh");

    expect(changed).toHaveBeenCalledOnce();
  });

  it("avisa de cada cambio de proveedores, también fuera de la vista", async () => {
    const onProvidersChanged = vi.fn();
    const { run, flows } = setup({ onProvidersChanged });

    run("aura.providers.refresh");
    await run("aura.providers.add");
    flows.add.mock.calls[0]![0].onChanged();
    await run("aura.providers.testConnection", { id: "openai" });
    flows.testConnection.mock.calls[0]![0].onChanged();

    expect(onProvidersChanged).toHaveBeenCalledTimes(3);
  });

  it("el comando Añadir lanza el alta solo con los proveedores comprobables y refresca al terminar con cambios", async () => {
    const { tree, run, flows, flowUi } = setup();
    const changed = changeCounter(tree());

    await run("aura.providers.add");

    expect(flows.add).toHaveBeenCalledOnce();
    const deps = flows.add.mock.calls[0]![0];
    expect(deps).toMatchObject({ ui: flowUi, checkableProviders: ["openai"] });
    expect(changed).not.toHaveBeenCalled();
    deps.onChanged();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("el comando Editar lanza la edición del proveedor de la fila", async () => {
    const { tree, run, flows, flowUi } = setup();
    const [item] = await tree().getChildren();
    const changed = changeCounter(tree());

    await run("aura.providers.edit", item);

    expect(flows.edit).toHaveBeenCalledOnce();
    const [deps, id] = flows.edit.mock.calls[0]!;
    expect(id).toBe("openai");
    expect(deps).toMatchObject({ ui: flowUi });
    deps.onChanged();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("el comando Eliminar lanza la eliminación del proveedor de la fila con el progreso en la vista", async () => {
    const { tree, run, flows, host } = setup();
    const [item] = await tree().getChildren();
    host.withViewProgress.mockClear();

    await run("aura.providers.delete", item);

    expect(flows.delete).toHaveBeenCalledOnce();
    const [deps, id] = flows.delete.mock.calls[0]!;
    expect(id).toBe("openai");
    const task = vi.fn(async () => "hecho");
    await expect(deps.ui.withProgress("Eliminando OpenAI…", task)).resolves.toBe("hecho");
    expect(host.withViewProgress).toHaveBeenCalledOnce();
  });

  it("el comando Probar conexión comprueba el proveedor de la fila y refresca la vista al terminar", async () => {
    const { tree, run, flows, flowUi } = setup();
    const [item] = await tree().getChildren();
    const changed = changeCounter(tree());

    await run("aura.providers.testConnection", item);

    expect(flows.testConnection).toHaveBeenCalledOnce();
    const [deps, id] = flows.testConnection.mock.calls[0]!;
    expect(id).toBe("openai");
    expect(deps).toMatchObject({ ui: flowUi });
    deps.onChanged();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("si la clave se rechaza al probar la conexión, editarla abre la edición de ese proveedor", async () => {
    const { tree, run, flows } = setup();
    const [item] = await tree().getChildren();
    await run("aura.providers.testConnection", item);
    const [deps] = flows.testConnection.mock.calls[0]!;

    await deps.editApiKey("openai");

    expect(flows.edit).toHaveBeenCalledOnce();
    expect(flows.edit.mock.calls[0]![1]).toBe("openai");
  });

  it("Probar conexión no hace nada si no recibe un proveedor", async () => {
    const { run, flows } = setup();

    await run("aura.providers.testConnection");

    expect(flows.testConnection).not.toHaveBeenCalled();
  });

  it("Editar y Eliminar no hacen nada si no reciben un proveedor", async () => {
    const { run, flows } = setup();

    await run("aura.providers.edit");
    await run("aura.providers.delete");

    expect(flows.edit).not.toHaveBeenCalled();
    expect(flows.delete).not.toHaveBeenCalled();
  });
});
