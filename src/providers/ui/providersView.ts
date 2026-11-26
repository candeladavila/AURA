import type { ProvidersService } from "../providersService";
import { runAddProvider, type AddProviderDeps } from "./addProviderFlow";
import { runDeleteProvider, type DeleteProviderDeps } from "./deleteProviderFlow";
import { runEditProvider, type EditProviderDeps } from "./editProviderFlow";
import type { ProviderItem } from "./providerItem";
import type { ProviderFlowUi } from "./providerSteps";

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
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "addProvider" | "updateApiKey" | "updateModels" | "deleteProvider">;
  checkableProviders: readonly string[];
  /** Flujos de la vista; se pueden sustituir en las pruebas. */
  flows?: {
    add(deps: AddProviderDeps): Promise<void>;
    edit(deps: EditProviderDeps, providerId: string): Promise<void>;
    delete(deps: DeleteProviderDeps, providerId: string): Promise<void>;
  };
}

export const defaultFlows = { add: runAddProvider, edit: runEditProvider, delete: runDeleteProvider };

export function registerProvidersView(_host: ProvidersViewHost, _deps: ProvidersViewDeps): Disposable[] {
  return [];
}
