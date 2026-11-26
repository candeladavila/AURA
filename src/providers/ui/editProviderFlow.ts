import type { ProvidersService } from "../providersService";
import type { ProviderFlowUi } from "./addProviderFlow";

export interface EditProviderDeps {
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "updateApiKey" | "updateModels">;
  ui: ProviderFlowUi;
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

export async function runEditProvider(_deps: EditProviderDeps, _providerId: string): Promise<void> {}
