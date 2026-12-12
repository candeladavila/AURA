import type { QuickInputButton, QuickPickItem } from "vscode";
import type { RequestHistoryFilter } from "../persistence/requestHistory";
import type { QuickPickLike } from "../providers/ui/providerSteps";
import type { FilterOptions } from "./historyFilter";

/** Lo que necesita la lista de filtros: la interfaz, las opciones, el filtro activo y cómo aplicarlo. */
export interface HistoryFilterFlowDeps {
  ui: { createQuickPick<T extends QuickPickItem>(): QuickPickLike<T>; backButton: QuickInputButton };
  options(): Promise<FilterOptions>;
  current(): RequestHistoryFilter;
  apply(filter: RequestHistoryFilter): unknown;
}

/** Lista de filtros del historial (docs/ui/hu11-historial.md, HU11-T04). */
export async function runHistoryFilter(_deps: HistoryFilterFlowDeps): Promise<void> {}
