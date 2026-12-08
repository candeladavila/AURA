import type { LocalDecide } from "./localLlmLevel";

export interface OllamaOptions {
  /** Modelo de decisión instalado en local, p. ej. `nimble`. */
  readonly model: string;
  readonly fetch?: typeof globalThis.fetch;
}

export const OLLAMA_URL = "";

/** Adaptador del nivel 2 a Ollama en `localhost` (https://docs.ollama.com/capabilities/decision). */
export function createOllamaDecide(_options: OllamaOptions): LocalDecide {
  return async () => ({});
}
