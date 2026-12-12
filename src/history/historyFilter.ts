import type { RequestHistoryEntry } from "../persistence/requestHistory";

export interface ProviderOption { readonly id: string; readonly name: string }
export interface ModelOption { readonly providerId: string; readonly providerName: string; readonly model: string }
export interface FilterOptions { readonly providers: readonly ProviderOption[]; readonly models: readonly ModelOption[] }

/** Proveedores y modelos que aparecen en el historial, para elegirlos en los filtros (HU11-T04). */
export function filterOptions(
  _entries: readonly RequestHistoryEntry[],
  _catalog: readonly { id: string; name: string }[],
): FilterOptions {
  return { providers: [], models: [] };
}
