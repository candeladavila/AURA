import type { RequestHistoryEntry, RequestHistoryStore } from "../persistence/requestHistory";

/** Lectura del historial que usa la vista: todas las entradas, de la más reciente a la más antigua. */
export type ReadHistory = () => Promise<readonly RequestHistoryEntry[]>;

/**
 * Único punto que conoce el contrato del almacén (HU11-T01). Si cambia la firma de `list`,
 * solo cambia esta función; la vista depende de `ReadHistory`.
 */
export function readerFor(store: Pick<RequestHistoryStore, "list">, accountId: string): ReadHistory {
  return () => store.list(accountId);
}
