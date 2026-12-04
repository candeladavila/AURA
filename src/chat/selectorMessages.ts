import type { ModelPair } from "./pairChooser";

/** Mensajes que la webview de la conversación envía a la extensión (diseño de HU07-T01). */
export type SelectorMessage =
  | { type: "ready" }
  | ({ type: "select" } & ModelPair)
  | ({ type: "send"; text: string } & ModelPair)
  | ({ type: "retry" } & ModelPair)
  | { type: "openProviders" };

export function parseSelectorMessage(_message: unknown): SelectorMessage | undefined {
  return undefined;
}
