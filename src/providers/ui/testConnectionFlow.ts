import type { ProvidersService } from "../providersService";
import type { ProviderFlowUi } from "./providerSteps";

export interface TestConnectionDeps {
  service: Pick<ProvidersService, "listProviders" | "testConnection">;
  ui: Pick<ProviderFlowUi, "showInformationMessage" | "showErrorMessage" | "withProgress">;
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
  /** Abre el cambio de clave del proveedor. */
  editApiKey(providerId: string): Promise<void>;
}

export async function runTestConnection(_deps: TestConnectionDeps, _providerId: string): Promise<void> {}
