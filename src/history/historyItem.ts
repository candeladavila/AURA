import { detectionTypeLabel } from "../chat/detectionReport";
import type { RequestHistoryEntry } from "../persistence/requestHistory";

/** Datos de una fila de la vista del historial, sin depender de la API de VS Code. */
export interface HistoryItem {
  id: string;
  chatId: string;
  label: string;
  description: string;
  icon: string;
  tooltip: string;
  accessibilityLabel: string;
  contextValue: "historyEntry" | "historyEntryWithoutChat";
}

/** Lo que la fila necesita fuera de la entrada: el nombre del proveedor y el título enmascarado del chat, si existe. */
export interface HistoryItemContext {
  providerName: string;
  chatTitle: string | undefined;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function sentAtText(sentAt: number): string {
  return new Date(sentAt).toLocaleString("es-ES", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function tokensText(total: number | null): string {
  return total === null ? "tokens sin datos" : plural(total, "token", "tokens");
}

function tokensDetail({ input, output, total }: RequestHistoryEntry["tokens"]): string {
  if (input === null && output === null && total === null) return "Tokens: sin datos";
  const part = (value: number | null, what: string) => (value === null ? `sin datos ${what}` : `${value} ${what}`);
  return `Tokens: ${part(input, "de entrada")}, ${part(output, "de salida")}, ${part(total, "en total")}`;
}

function sensitiveText(count: number): string {
  return count === 0 ? "sin datos sensibles" : plural(count, "dato sensible", "datos sensibles");
}

/**
 * Fila de una petición del historial (docs/ui/hu11-historial.md). Solo usa metadatos del contrato
 * de HU11-T01 y el título del chat, que ya está enmascarado: nunca muestra un secreto (RNF-01).
 */
export function toHistoryItem(entry: RequestHistoryEntry, { providerName, chatTitle }: HistoryItemContext): HistoryItem {
  const when = sentAtText(entry.sentAt);
  const sensitive = entry.detections.reduce((sum, { count }) => sum + count, 0);
  const summary = [providerName, entry.pair.model, tokensText(entry.tokens.total), sensitiveText(sensitive)];
  if (chatTitle === undefined) summary.push("chat eliminado");

  const tooltip = [
    chatTitle === undefined ? "Este chat se eliminó junto con sus datos sensibles guardados." : `Chat: ${chatTitle}`,
    tokensDetail(entry.tokens),
    ...(sensitive === 0
      ? ["Sin datos sensibles"]
      : ["Datos sensibles:", ...entry.detections.map(({ type, count }) => `${detectionTypeLabel(type) ?? type}: ${count}`)]),
    ...(entry.pair.level === undefined ? [] : [`Elegido por el modo Auto (nivel ${entry.pair.level})`]),
  ];

  return {
    id: entry.id,
    chatId: entry.chatId,
    label: when,
    description: summary.join(" · "),
    icon: sensitive === 0 ? "circle-outline" : "shield",
    tooltip: tooltip.join("\n"),
    accessibilityLabel: [when, ...summary].join(", "),
    contextValue: chatTitle === undefined ? "historyEntryWithoutChat" : "historyEntry",
  };
}
