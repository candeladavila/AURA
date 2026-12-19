import type { RequestHistoryEntry, RequestHistoryFilter, RequestHistoryStore } from "../persistence/requestHistory";

/** Lectura del historial que usa la vista, de la más reciente a la más antigua, con los filtros de HU11-T01. */
export type ReadHistory = (filter?: RequestHistoryFilter) => Promise<readonly RequestHistoryEntry[]>;

/**
 * Único punto que conoce el contrato del almacén (HU11-T01). Si cambia la firma de `list`,
 * solo cambia esta función; la vista depende de `ReadHistory`.
 */
export function readerFor(store: Pick<RequestHistoryStore, "list">): ReadHistory {
  return (filter) => (filter === undefined ? store.list() : store.list(filter));
}
