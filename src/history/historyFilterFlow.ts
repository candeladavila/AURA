import type { QuickInputButton, QuickPickItem, QuickPickItemKind } from "vscode";
import type { RequestHistoryFilter } from "../persistence/requestHistory";
import { back, cancelled, prompt, type QuickPickLike, type StepResult } from "../providers/ui/providerSteps";
import type { FilterOptions } from "./historyFilter";

/** Lo que necesita la lista de filtros: la interfaz, las opciones, el filtro activo y cómo aplicarlo. */
export interface HistoryFilterFlowDeps {
  ui: { createQuickPick<T extends QuickPickItem>(): QuickPickLike<T>; backButton: QuickInputButton };
  options(): Promise<FilterOptions>;
  current(): RequestHistoryFilter;
  apply(filter: RequestHistoryFilter): unknown;
}

/** Valor de `QuickPickItemKind.Separator`; el enum de VS Code no existe fuera del editor. */
const separator = -1 as QuickPickItemKind;

const all = "Todos";
const providerLabel = "Proveedor";
const modelLabel = "Modelo";
const detectionsLabel = "Datos sensibles";
const clearLabel = "Quitar filtros";
const detectionChoices: { label: string; value: boolean | undefined }[] = [
  { label: "Con y sin datos sensibles", value: undefined },
  { label: "Con datos sensibles", value: true },
  { label: "Sin datos sensibles", value: false },
];

interface Choice<T> extends QuickPickItem { value: T }

/** Muestra una lista y devuelve el valor elegido, Atrás o la cancelación. */
async function pick<T>(deps: HistoryFilterFlowDeps, title: string, items: Choice<T>[], withBack: boolean): Promise<StepResult<T>> {
  const input = deps.ui.createQuickPick<Choice<T>>();
  input.title = title;
  input.items = items;
  if (withBack) input.buttons = [deps.ui.backButton];
  // Se devuelve el elemento y no su valor: «Todos» vale undefined, que para prompt es no elegir nada.
  const chosen = await prompt(input, deps.ui.backButton, () => input.selectedItems[0]);
  return chosen === back || chosen === cancelled ? chosen : chosen.value;
}

/** Copia del filtro sin los campos indefinidos: un filtro omitido no restringe la lectura (HU11-T01). */
function withField<K extends keyof RequestHistoryFilter>(filter: RequestHistoryFilter, key: K, value: RequestHistoryFilter[K]): RequestHistoryFilter {
  const { [key]: _removed, ...rest } = filter;
  return value === undefined ? rest : { ...rest, [key]: value };
}

function chooseProvider(deps: HistoryFilterFlowDeps, options: FilterOptions) {
  return pick<string | undefined>(deps, providerLabel, [
    { label: all, value: undefined },
    ...options.providers.map(({ id, name }) => ({ label: name, value: id })),
  ], true);
}

/** Con un proveedor elegido, sus modelos; si no, cada modelo una vez con los proveedores que lo usaron. */
function chooseModel(deps: HistoryFilterFlowDeps, options: FilterOptions, providerId: string | undefined) {
  const providersByModel = new Map<string, string[]>();
  for (const option of options.models) {
    if (providerId !== undefined && option.providerId !== providerId) continue;
    providersByModel.set(option.model, [...(providersByModel.get(option.model) ?? []), option.providerName]);
  }
  return pick<string | undefined>(deps, modelLabel, [
    { label: all, value: undefined },
    ...[...providersByModel].map(([model, providers]) => ({
      label: model,
      value: model,
      ...(providerId === undefined ? { description: providers.join(", ") } : {}),
    })),
  ], true);
}

function chooseDetections(deps: HistoryFilterFlowDeps) {
  return pick<boolean | undefined>(deps, detectionsLabel, detectionChoices, true);
}

function menuItems(filter: RequestHistoryFilter, options: FilterOptions): Choice<string>[] {
  const providerName = filter.providerId === undefined
    ? all
    : options.providers.find(({ id }) => id === filter.providerId)?.name ?? filter.providerId;
  return [
    { label: providerLabel, description: providerName, value: providerLabel },
    { label: modelLabel, description: filter.model ?? all, value: modelLabel },
    { label: detectionsLabel, description: detectionChoices.find(({ value }) => value === filter.hasDetections)!.label, value: detectionsLabel },
    { label: "", kind: separator, value: "" },
    { label: clearLabel, value: clearLabel },
  ];
}

/**
 * Lista de filtros del historial (docs/ui/hu11-historial.md, HU11-T04). Cada opción elegida se
 * aplica al momento y vuelve a la lista, para poder combinarlos. Esc cierra la lista.
 */
export async function runHistoryFilter(deps: HistoryFilterFlowDeps): Promise<void> {
  const options = await deps.options();
  for (;;) {
    const filter = deps.current();
    const chosen = await pick(deps, "Filtrar historial", menuItems(filter, options), false);
    if (chosen === cancelled || chosen === back) return;
    if (chosen === clearLabel) {
      deps.apply({});
      return;
    }
    if (chosen === providerLabel) {
      const providerId = await chooseProvider(deps, options);
      if (providerId === cancelled) return;
      if (providerId === back) continue;
      const keepsModel = providerId === undefined
        || options.models.some((option) => option.providerId === providerId && option.model === filter.model);
      deps.apply(withField(keepsModel ? filter : withField(filter, "model", undefined), "providerId", providerId));
    } else if (chosen === modelLabel) {
      const model = await chooseModel(deps, options, filter.providerId);
      if (model === cancelled) return;
      if (model === back) continue;
      deps.apply(withField(filter, "model", model));
    } else {
      const hasDetections = await chooseDetections(deps);
      if (hasDetections === cancelled) return;
      if (hasDetections === back) continue;
      deps.apply(withField(filter, "hasDetections", hasDetections));
    }
  }
}
