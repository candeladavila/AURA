import type { RequestHistoryEntry, RequestHistoryFilter } from "../persistence/requestHistory";

export interface ProviderOption { readonly id: string; readonly name: string }
export interface ModelOption { readonly providerId: string; readonly providerName: string; readonly model: string }
export interface FilterOptions { readonly providers: readonly ProviderOption[]; readonly models: readonly ModelOption[] }

/** Proveedores y modelos que aparecen en el historial, para elegirlos en los filtros (HU11-T04). */
export function filterOptions(
  entries: readonly RequestHistoryEntry[],
  catalog: readonly { id: string; name: string }[],
): FilterOptions {
  const names = new Map(catalog.map(({ id, name }) => [id, name]));
  const providers = new Map<string, ProviderOption>();
  const models = new Map<string, ModelOption>();
  for (const { pair: { providerId, model } } of entries) {
    const providerName = names.get(providerId) ?? providerId;
    providers.set(providerId, { id: providerId, name: providerName });
    models.set(JSON.stringify([providerId, model]), { providerId, providerName, model });
  }
  return {
    providers: [...providers.values()].sort((a, b) => compare(a.name, b.name)),
    models: [...models.values()].sort((a, b) => compare(a.model, b.model) || compare(a.providerName, b.providerName)),
  };
}

const compare = (a: string, b: string) => a.localeCompare(b, "es");

/** Texto de los filtros activos, encima de las filas. Sin filtros activos, no hay texto. */
export function describeFilter(
  filter: RequestHistoryFilter,
  catalog: readonly { id: string; name: string }[],
): string | undefined {
  const parts: string[] = [];
  if (filter.providerId !== undefined) {
    parts.push(`proveedor ${catalog.find(({ id }) => id === filter.providerId)?.name ?? filter.providerId}`);
  }
  if (filter.model !== undefined) parts.push(`modelo ${filter.model}`);
  if (filter.hasDetections !== undefined) parts.push(filter.hasDetections ? "con datos sensibles" : "sin datos sensibles");
  return parts.length === 0 ? undefined : `Filtrado por: ${parts.join(" · ")}`;
}
