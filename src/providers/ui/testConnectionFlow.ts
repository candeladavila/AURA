import type { ProvidersService } from "../providersService";
import { connectionFailureMessage, reportingErrors, retry, type ProviderFlowUi } from "./providerSteps";

export interface TestConnectionDeps {
  service: Pick<ProvidersService, "listProviders" | "testConnection">;
  ui: Pick<ProviderFlowUi, "showInformationMessage" | "showErrorMessage" | "withProgress">;
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
  /** Abre el cambio de clave del proveedor. */
  editApiKey(providerId: string): Promise<void>;
}

const editKey = "Editar API Key";

/** Vuelve a comprobar la conexión de un proveedor guardado. */
export function runTestConnection(deps: TestConnectionDeps, providerId: string): Promise<void> {
  return reportingErrors(deps.ui, () => testConnection(deps, providerId));
}

async function testConnection(deps: TestConnectionDeps, providerId: string): Promise<void> {
  const provider = (await deps.service.listProviders()).find((entry) => entry.id === providerId);
  if (!provider) return;

  for (;;) {
    const result = await deps.ui.withProgress(
      `Comprobando la conexión con ${provider.name}…`,
      () => deps.service.testConnection(provider.id),
    );
    deps.onChanged();
    if (result.ok) {
      void deps.ui.showInformationMessage(`La conexión con ${provider.name} es correcta.`);
      return;
    }

    const message = connectionFailureMessage(provider.name, result.reason);
    if (result.reason === "invalid-key") {
      if (await deps.ui.showErrorMessage(message, editKey) === editKey) await deps.editApiKey(provider.id);
      return;
    }
    if (await deps.ui.showErrorMessage(message, retry) !== retry) return;
  }
}
