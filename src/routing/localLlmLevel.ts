import type { MaskedText } from "../masking/mask-secrets";
import type { QueryCategory } from "./categories";

/** Opción con la que el LLM local indica que no sabe clasificar la consulta. */
export const ABSTAIN_OPTION = "abstencion";

/**
 * Pregunta al LLM local por la categoría y devuelve la probabilidad de cada opción, incluida `abstencion`.
 * Debe abortar cuando se dispare `signal`.
 */
export type LocalDecide = (prompt: MaskedText, signal: AbortSignal) => Promise<Readonly<Record<string, number>>>;

/** Umbral provisional del diseño de HU12-T01 (docs/hu12-diseno-enrutamiento.md#secuencia-y-umbrales). */
export const MIN_LOCAL_SCORE = 0;
export const LOCAL_TIMEOUT_MS = 0;

export interface LocalLlmOptions {
  readonly decide: LocalDecide;
  readonly minScore?: number;
  readonly timeoutMs?: number;
}

/** Nivel 2 del enrutador: LLM local opcional (ADR-006). Devuelve `undefined` si se abstiene o no está disponible. */
export function createLocalLlmLevel(_options: LocalLlmOptions): (prompt: MaskedText) => Promise<QueryCategory | undefined> {
  return async () => undefined;
}
