import type { QuickPickItem } from "vscode";
import { apiBillingNotices } from "../apiBillingNotices";
import type { CatalogEntry, ProvidersService } from "../providersService";
import { askApiKey, back, cancelled, checkAndSave, pickModels, prompt, reportingErrors, type ProviderFlowUi } from "./providerSteps";

export interface AddProviderDeps {
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "addProvider">;
  ui: ProviderFlowUi;
  /** Proveedores cuya conexión se puede comprobar; solo esos se ofrecen en el alta. */
  checkableProviders: readonly string[];
  chatGpt?: { canConnect(): Promise<boolean>; connect(): Promise<void> };
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

type ProviderPick = QuickPickItem & ({ provider: CatalogEntry } | { connect(): Promise<void> });

/** Lo elegido hasta ahora en el alta, que se conserva al volver atrás. */
interface AddState {
  provider?: CatalogEntry;
  models?: string[];
}

const totalSteps = 3;

/** Selección de proveedor y alta con API Key o consentimiento de ChatGPT. */
export function runAddProvider(deps: AddProviderDeps): Promise<void> {
  return reportingErrors(deps.ui, () => addProvider(deps));
}

async function addProvider(deps: AddProviderDeps): Promise<void> {
  const configured = new Set((await deps.service.listProviders()).map((provider) => provider.id));
  const available = (await deps.service.listCatalog())
    .filter((entry) => deps.checkableProviders.includes(entry.id) && !configured.has(entry.id));
  const chatGpt = await deps.chatGpt?.canConnect() ? deps.chatGpt : undefined;
  if (available.length === 0 && !chatGpt) {
    void deps.ui.showInformationMessage("Ya están configurados todos los proveedores disponibles.");
    return;
  }

  const state: AddState = {};
  for (;;) {
    const chosen = await pickProvider(deps.ui, available, state.provider, chatGpt);
    if (chosen === cancelled || chosen === back) return;
    if ("connect" in chosen) return chosen.connect();
    const { provider } = chosen;
    if (provider.id !== state.provider?.id) delete state.models;
    state.provider = provider;
    if (await completeProvider(deps, provider, state) !== back) return;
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

function pickProvider(ui: ProviderFlowUi, available: CatalogEntry[], previous: CatalogEntry | undefined, chatGpt: AddProviderDeps["chatGpt"]) {
  const pick = ui.createQuickPick<ProviderPick>();
  pick.title = "Añadir proveedor";
  pick.step = 1;
  pick.totalSteps = totalSteps;
  pick.placeholder = "Elige un proveedor";
  const items = available.map<ProviderPick>((provider) => {
    const detail = apiBillingNotices.get(provider.id);
    return { label: provider.name, provider, ...(detail === undefined ? {} : { detail }) };
  });
  if (chatGpt) items.push({ label: "Suscripción ChatGPT", description: "Conectar con tu cuenta", connect: () => chatGpt.connect() });
  pick.items = items;
  pick.activeItems = items.filter((item) => "provider" in item && item.provider.id === previous?.id);
  return prompt(pick, ui.backButton, () => pick.selectedItems[0] ?? pick.activeItems[0]);
}
