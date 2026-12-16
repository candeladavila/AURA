import type { ModelPair } from "./pairChooser";

export type ManageChatAction = { type: "renameChat" | "deleteChat"; chatId: string };
export type SavedChatAction = { type: "openChat"; chatId: string } | ManageChatAction;

/** Mensajes que la webview de la conversación envía a la extensión (diseño de HU07-T01). */
export type SelectorMessage =
  | { type: "ready" }
  | ({ type: "select" } & ModelPair)
  | ({ type: "send"; text: string; mode?: "auto" } & ModelPair)
  | ({ type: "retry"; mode?: "auto" } & ModelPair)
  | { type: "showChatHistory" }
  | SavedChatAction
  | { type: "openProviders" }
  | { type: "manageSubscription" };

function readText(message: object, field: string): string | undefined {
  const value: unknown = Reflect.get(message, field);
  if (typeof value !== "string" || !value.trim()) return undefined;
  return value;
}

function readPair(message: object): ModelPair | undefined {
  const providerId = readText(message, "providerId");
  const model = readText(message, "model");
  if (providerId === undefined || model === undefined) return undefined;
  return { providerId, model };
}

/** Interpreta un mensaje de la webview. Devuelve `undefined` si no es uno de los acordados o está mal formado. */
export function parseSelectorMessage(message: unknown): SelectorMessage | undefined {
  if (typeof message !== "object" || message === null) return undefined;
  const type: unknown = Reflect.get(message, "type");
  if (type === "ready" || type === "openProviders" || type === "showChatHistory" || type === "manageSubscription") return { type };
  if (type === "openChat" || type === "renameChat" || type === "deleteChat") {
    const chatId = readText(message, "chatId");
    if (chatId === undefined) return undefined;
    return { type, chatId };
  }
  if (type !== "select" && type !== "send" && type !== "retry") return undefined;

  const pair = readPair(message);
  if (!pair) return undefined;
  if (type === "select") return { type, ...pair };
  // Modo Auto (HU12-T02): cualquier otro valor se trata como modo manual.
  const mode = Reflect.get(message, "mode") === "auto" ? { mode: "auto" as const } : {};
  if (type === "retry") return { type, ...pair, ...mode };
  const text = readText(message, "text");
  if (text === undefined) return undefined;
  return { type, text, ...pair, ...mode };
}
