import type { QuickPickItem } from "vscode";
import type { ProviderView, ProvidersService } from "../providersService";
import { back, cancelled, failureMessage, prompt, type ProviderFlowUi } from "./addProviderFlow";

export interface EditProviderDeps {
  service: Pick<ProvidersService, "listCatalog" | "listProviders" | "updateApiKey" | "updateModels">;
  ui: ProviderFlowUi;
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

const changeKey = "Cambiar la API Key";
const changeModels = "Cambiar los modelos";
const maskPrefix = "••••••••";

/** Edición de un proveedor: cambiar su API Key o sus modelos. */
export async function runEditProvider(deps: EditProviderDeps, providerId: string): Promise<void> {
  const provider = (await deps.service.listProviders()).find((entry) => entry.id === providerId);
  if (!provider) return;

  if (provider.maskedApiKey === undefined) {
    await changeApiKey(deps, provider, false);
    return;
  }

  let option: string | undefined;
  let models = provider.models;
  for (;;) {
    const chosen = await pickOption(deps.ui, provider, option);
    if (chosen === cancelled || chosen === back) return;
    option = chosen;
    if (chosen === changeKey) {
      if (await changeApiKey(deps, provider, true) !== back) return;
    } else {
      const catalogModels = (await deps.service.listCatalog()).find((entry) => entry.id === provider.id)?.models ?? [];
      const selected = await pickModels(deps.ui, provider, catalogModels, models);
      if (selected === cancelled) return;
      if (Array.isArray(selected)) {
        await deps.service.updateModels(provider.id, selected);
        deps.onChanged();
        void deps.ui.showInformationMessage(`Se han actualizado los modelos de ${provider.name}.`);
        return;
      }
      models = selected.current;
    }
  }
}

function pickOption(ui: ProviderFlowUi, provider: ProviderView, previous: string | undefined) {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = `Editar ${provider.name}`;
  pick.step = 1;
  pick.totalSteps = 2;
  pick.placeholder = "¿Qué quieres cambiar?";
  pick.items = [{ label: changeKey }, { label: changeModels }];
  pick.activeItems = pick.items.filter((item) => item.label === previous);
  return prompt(pick, ui.backButton, () => (pick.selectedItems[0] ?? pick.activeItems[0])?.label);
}

/** Pide y guarda una nueva clave. Devuelve `back` si el usuario vuelve al menú. */
async function changeApiKey(deps: EditProviderDeps, provider: ProviderView, withMenu: boolean) {
  for (;;) {
    const input = deps.ui.createInputBox();
    input.title = `Editar ${provider.name}`;
    if (withMenu) {
      input.step = 2;
      input.totalSteps = 2;
      input.buttons = [deps.ui.backButton];
    }
    input.password = true;
    input.ignoreFocusOut = true;
    input.value = "";
    input.prompt = keyPrompt(provider);
    input.onDidChangeValue(() => { input.validationMessage = undefined; });
    const apiKey = await prompt(input, deps.ui.backButton, () => {
      if (!input.value.trim()) {
        input.validationMessage = "La API Key no puede estar vacía.";
        return undefined;
      }
      return input.value;
    });
    if (apiKey === cancelled || apiKey === back) return apiKey;

    const result = await deps.ui.withProgress(
      `Comprobando la conexión con ${provider.name}…`,
      () => deps.service.updateApiKey(provider.id, apiKey),
    );
    if (result.ok) {
      deps.onChanged();
      void deps.ui.showInformationMessage(`Se ha actualizado la API Key de ${provider.name}.`);
      return undefined;
    }
    const [message, action] = failureMessage(provider.name, result.reason);
    if (await deps.ui.showErrorMessage(message, action) !== action) return undefined;
  }
}

function keyPrompt(provider: ProviderView): string {
  if (provider.maskedApiKey === undefined) return `Pega la API Key de ${provider.name}.`;
  const visible = provider.maskedApiKey.slice(maskPrefix.length);
  return visible
    ? `La clave actual termina en ${visible} (${provider.maskedApiKey}). La nueva clave la sustituirá.`
    : `Ya hay una API Key guardada (${provider.maskedApiKey}). La nueva clave la sustituirá.`;
}

/** Devuelve los modelos aceptados, o `{ current }` con lo marcado si el usuario vuelve al menú. */
function pickModels(ui: ProviderFlowUi, provider: ProviderView, catalogModels: string[], selected: string[]) {
  const pick = ui.createQuickPick<QuickPickItem>();
  pick.title = `Editar ${provider.name}`;
  pick.step = 2;
  pick.totalSteps = 2;
  pick.canSelectMany = true;
  pick.placeholder = "Selecciona los modelos";
  pick.buttons = [ui.backButton];
  pick.items = catalogModels.map((model) => ({ label: model }));
  pick.selectedItems = pick.items.filter((item) => selected.includes(item.label));
  return prompt(pick, ui.backButton, () => {
    if (pick.selectedItems.length === 0) {
      pick.placeholder = "Selecciona al menos un modelo.";
      return undefined;
    }
    return pick.selectedItems.map((item) => item.label);
  }).then((result) => result === back ? { current: pick.selectedItems.map((item) => item.label) } : result);
}
