import type { ProvidersService } from "../providersService";
import { runAddProvider, type AddProviderDeps } from "./addProviderFlow";
import { runDeleteProvider, type DeleteProviderDeps } from "./deleteProviderFlow";
import { runEditProvider, type EditProviderDeps } from "./editProviderFlow";
import type { ProviderItem } from "./providerItem";
import { ProvidersList } from "./providersList";
import type { ProviderFlowUi } from "./providerSteps";
import { runTestConnection, type TestConnectionDeps } from "./testConnectionFlow";

interface Disposable { dispose(): unknown }

/** Lo que la vista necesita de VS Code; en la extensión lo construye un adaptador fino sobre su API. */
export interface ProvidersViewHost {
  createTreeView(viewId: string, options: { treeDataProvider: unknown }): Disposable;
  registerCommand(command: string, callback: (...args: unknown[]) => unknown): Disposable;
  setContext(key: string, value: boolean): PromiseLike<unknown>;
  withViewProgress<T>(task: () => Promise<T>): PromiseLike<T>;
  toTreeItem(item: ProviderItem): unknown;
  flowUi: ProviderFlowUi & Pick<DeleteProviderDeps["ui"], "showWarningMessage">;
}

export interface ProvidersViewDeps {
  service: Pick<ProvidersService,
    "listCatalog" | "listProviders" | "addProvider" | "updateApiKey" | "updateModels" | "deleteProvider" | "testConnection">;
  checkableProviders: readonly string[];
  chatGpt?: AddProviderDeps["chatGpt"];
  /** Se llama cada vez que cambian los proveedores, para que otras vistas (la conversación) los vuelvan a leer. */
  onProvidersChanged?: () => void;
  /** Flujos de la vista; se pueden sustituir en las pruebas. */
  flows?: {
    add(deps: AddProviderDeps): Promise<void>;
    edit(deps: EditProviderDeps, providerId: string): Promise<void>;
    delete(deps: DeleteProviderDeps, providerId: string): Promise<void>;
    testConnection(deps: TestConnectionDeps, providerId: string): Promise<void>;
  };
}

export const providersViewId = "aura.providers";

const defaultFlows = { add: runAddProvider, edit: runEditProvider, delete: runDeleteProvider, testConnection: runTestConnection };

function isProviderItem(value: unknown): value is ProviderItem {
  return typeof value === "object" && value !== null && typeof (value as ProviderItem).id === "string";
}

/** Registra la vista de proveedores y sus comandos. Devuelve lo que hay que liberar al desactivar. */
export function registerProvidersView(host: ProvidersViewHost, deps: ProvidersViewDeps): Disposable[] {
  const flows = deps.flows ?? defaultFlows;
  const list = new ProvidersList({
    service: deps.service,
    setContext: (key, value) => host.setContext(key, value),
    withProgress: (task) => host.withViewProgress(task),
  });

  let listeners: Array<() => void> = [];
  const refresh = () => {
    for (const listener of [...listeners]) listener();
    deps.onProvidersChanged?.();
  };
  const treeDataProvider = {
    onDidChangeTreeData: (listener: () => void) => {
      listeners.push(listener);
      return { dispose: () => { listeners = listeners.filter((entry) => entry !== listener); } };
    },
    getChildren: (element?: ProviderItem) => {
      if (element) return [];
      return list.load();
    },
    getTreeItem: (element: ProviderItem) => host.toTreeItem(element),
  };

  const { flowUi } = host;
  const editProvider = (providerId: string) =>
    flows.edit({ service: deps.service, ui: flowUi, onChanged: refresh }, providerId);
  return [
    host.createTreeView(providersViewId, { treeDataProvider }),
    host.registerCommand("aura.providers.refresh", refresh),
    host.registerCommand("aura.providers.add", () => flows.add({
      service: deps.service, ui: flowUi, checkableProviders: deps.checkableProviders, onChanged: refresh,
      ...(deps.chatGpt && { chatGpt: deps.chatGpt }),
    })),
    host.registerCommand("aura.providers.testConnection", async (item?: unknown) => {
      if (isProviderItem(item)) {
        await flows.testConnection({ service: deps.service, ui: flowUi, onChanged: refresh, editApiKey: editProvider }, item.id);
      }
    }),
    host.registerCommand("aura.providers.edit", async (item?: unknown) => {
      if (isProviderItem(item)) await editProvider(item.id);
    }),
    host.registerCommand("aura.providers.delete", async (item?: unknown) => {
      if (!isProviderItem(item)) return;
      const ui = { ...flowUi, withProgress: <T>(_title: string, task: () => Promise<T>) => host.withViewProgress(task) };
      await flows.delete({ service: deps.service, ui, onChanged: refresh }, item.id);
    }),
  ];
}
