import type { QuickPickItem } from "vscode";
import type { ProviderView, ProvidersService } from "../providersService";
import { visibleKeyEnd } from "./providerItem";
import { askApiKey, back, cancelled, checkAndSave, pickModels, prompt, reportingErrors, type ProviderFlowUi } from "./providerSteps";

export interface EditProviderDeps {
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "updateApiKey" | "updateModels">;
  ui: ProviderFlowUi;
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

const changeKey = "Cambiar la API Key";
const changeModels = "Cambiar los modelos";
const totalSteps = 2;

/** Edición de un proveedor: cambiar su API Key o sus modelos. */
export function runEditProvider(deps: EditProviderDeps, providerId: string): Promise<void> {
  return reportingErrors(deps.ui, () => editProvider(deps, providerId));
}

async function editProvider(deps: EditProviderDeps, providerId: string): Promise<void> {
  const provider = (await deps.service.listProviders()).find((entry) => entry.id === providerId);
  if (!provider) return;

  if (provider.maskedApiKey === undefined) {
    await changeApiKey(deps, provider, false);
    return;
  }

  let option: string | undefined;
  let marked = provider.models;
  for (;;) {
    const chosen = await pickOption(deps.ui, provider, option);
    if (chosen === cancelled || chosen === back) return;
    option = chosen;

    if (chosen === changeKey) {
      if (await changeApiKey(deps, provider, true) !== back) return;
      continue;
    }

    const catalogModels = (await deps.service.listCatalog()).find((entry) => entry.id === provider.id)?.models ?? [];
    const models = await pickModels(deps.ui, {
      title: `Editar ${provider.name}`,
      position: { step: 2, totalSteps },
      models: catalogModels,
      selected: marked,
    });
    marked = models.marked;
    if (models.result === back) continue;
    if (models.result === cancelled) return;

    await deps.service.updateModels(provider.id, models.result);
    deps.onChanged();
    void deps.ui.showInformationMessage(`Se han actualizado los modelos de ${provider.name}.`);
    return;
  }
}

function pickOption(ui: ProviderFlowUi, provider: ProviderView, previous: string | undefined) {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = `Editar ${provider.name}`;
  pick.step = 1;
  pick.totalSteps = totalSteps;
  pick.placeholder = "¿Qué quieres cambiar?";
  pick.items = [{ label: changeKey }, { label: changeModels }];
  pick.activeItems = pick.items.filter((item) => item.label === previous);
  return prompt(pick, ui.backButton, () => (pick.selectedItems[0] ?? pick.activeItems[0])?.label);
}

/** Pide, comprueba y guarda una nueva clave. Devuelve `back` si el usuario vuelve al menú. */
async function changeApiKey(deps: EditProviderDeps, provider: ProviderView, fromMenu: boolean) {
  for (;;) {
    const apiKey = await askApiKey(deps.ui, {
      title: `Editar ${provider.name}`,
      prompt: keyPrompt(provider),
      ...(fromMenu ? { position: { step: 2, totalSteps } } : {}),
    });
    if (apiKey === cancelled || apiKey === back) return apiKey;

    const outcome = await checkAndSave(deps.ui, provider.name, () => deps.service.updateApiKey(provider.id, apiKey), () => {
      deps.onChanged();
      void deps.ui.showInformationMessage(`Se ha actualizado la API Key de ${provider.name}.`);
    });
    if (outcome !== "retry") return undefined;
  }
}

function keyPrompt(provider: ProviderView): string {
  if (provider.maskedApiKey === undefined) return `Pega la API Key de ${provider.name}.`;
  const visible = visibleKeyEnd(provider.maskedApiKey);
  if (visible) return `La clave actual termina en ${visible} (${provider.maskedApiKey}). La nueva clave la sustituirá.`;
  return `Ya hay una API Key guardada (${provider.maskedApiKey}). La nueva clave la sustituirá.`;
}
