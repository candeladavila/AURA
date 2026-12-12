import type { QuickPickItem } from "vscode";
import { apiBillingNotices } from "../apiBillingNotices";
import type { CatalogEntry, ProvidersService } from "../providersService";
import { askApiKey, back, cancelled, checkAndSave, pickModels, prompt, reportingErrors, type ProviderFlowUi } from "./providerSteps";

export interface AddProviderDeps {
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "addProvider">;
  ui: ProviderFlowUi;
  /** Proveedores cuya conexión se puede comprobar; solo esos se ofrecen en el alta. */
  checkableProviders: readonly string[];
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

interface ProviderPick extends QuickPickItem { provider: CatalogEntry }

/** Lo elegido hasta ahora en el alta, que se conserva al volver atrás. */
interface AddState {
  provider?: CatalogEntry;
  models?: string[];
}

const totalSteps = 3;

/** Alta de un proveedor en tres pasos: proveedor, modelos y API Key. */
export function runAddProvider(deps: AddProviderDeps): Promise<void> {
  return reportingErrors(deps.ui, () => addProvider(deps));
}

async function addProvider(deps: AddProviderDeps): Promise<void> {
  const configured = new Set((await deps.service.listProviders()).map((provider) => provider.id));
  const available = (await deps.service.listCatalog())
    .filter((entry) => deps.checkableProviders.includes(entry.id) && !configured.has(entry.id));
  if (available.length === 0) {
    void deps.ui.showInformationMessage("Ya están configurados todos los proveedores disponibles.");
    return;
  }

  const state: AddState = {};
  for (;;) {
    const chosen = await pickProvider(deps.ui, available, state.provider);
    if (chosen === cancelled || chosen === back) return;
    if (chosen.id !== state.provider?.id) delete state.models;
    state.provider = chosen;
    if (await completeProvider(deps, chosen, state) !== back) return;
  }
}

/** Pasos 2 y 3 para el proveedor elegido. Devuelve `back` si el usuario vuelve al paso 1. */
async function completeProvider(deps: AddProviderDeps, provider: CatalogEntry, state: AddState) {
  const title = `Añadir ${provider.name}`;
  for (;;) {
    const { result: models } = await pickModels(deps.ui, {
      title,
      position: { step: 2, totalSteps },
      models: provider.models,
      selected: state.models ?? provider.models,
    });
    if (models === cancelled || models === back) return models;
    state.models = models;

    for (;;) {
      const apiKey = await askApiKey(deps.ui, {
        title,
        position: { step: 3, totalSteps },
        prompt: `Pega la API Key de ${provider.name}. Se guardará cifrada en el almacén seguro del sistema.`,
      });
      if (apiKey === cancelled) return cancelled;
      if (apiKey === back) break;

      const outcome = await checkAndSave(deps.ui, provider.name, () => deps.service.addProvider(provider.id, models, apiKey), () => {
        deps.onChanged();
        void deps.ui.showInformationMessage(`${provider.name} se ha añadido y la conexión es correcta.`);
      });
      if (outcome !== "retry") return undefined;
    }
  }
}

function pickProvider(ui: ProviderFlowUi, available: CatalogEntry[], previous: CatalogEntry | undefined) {
  const pick = ui.createQuickPick<ProviderPick>();
  pick.title = "Añadir proveedor";
  pick.step = 1;
  pick.totalSteps = totalSteps;
  pick.placeholder = "Elige un proveedor";
  pick.items = available.map((provider) => {
    const detail = apiBillingNotices.get(provider.id);
    return { label: provider.name, provider, ...(detail === undefined ? {} : { detail }) };
  });
  pick.activeItems = pick.items.filter((item) => item.provider.id === previous?.id);
  return prompt(pick, ui.backButton, () => (pick.selectedItems[0] ?? pick.activeItems[0])?.provider);
}
