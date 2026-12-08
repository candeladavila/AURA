import type { MaskedText } from "../masking/mask-secrets";
import { QUERY_CATEGORIES, type QueryCategory } from "./categories";

/** Opción con la que el LLM local indica que no sabe clasificar la consulta. */
export const ABSTAIN_OPTION = "abstencion";

/**
 * Pregunta al LLM local por la categoría y devuelve la probabilidad de cada opción, incluida `abstencion`.
 * Debe abortar cuando se dispare `signal`.
 */
export type LocalDecide = (prompt: MaskedText, signal: AbortSignal) => Promise<Readonly<Record<string, number>>>;

/** Umbral provisional del diseño de HU12-T01 (docs/hu12-diseno-enrutamiento.md#secuencia-y-umbrales). */
export const MIN_LOCAL_SCORE = 0.95;
/** Tiempo máximo de espera al LLM local antes de abstenerse. */
export const LOCAL_TIMEOUT_MS = 2000;

export interface LocalLlmOptions {
  readonly decide: LocalDecide;
  readonly minScore?: number;
  readonly timeoutMs?: number;
}

const isCategory = (option: string): option is QueryCategory => (QUERY_CATEGORIES as readonly string[]).includes(option);

/** La categoría ganadora si las puntuaciones son válidas, llega al umbral y no empata con otra opción. */
function winner(probabilities: Readonly<Record<string, number>>, minScore: number): QueryCategory | undefined {
  const entries = Object.entries(probabilities);
  if (entries.some(([, score]) => !Number.isFinite(score) || score < 0 || score > 1)) return undefined;
  const [first, second] = entries.sort(([, a], [, b]) => b - a);
  if (!first || first[1] < minScore || (second && second[1] === first[1])) return undefined;
  return isCategory(first[0]) ? first[0] : undefined;
}

/**
 * Nivel 2 del enrutador: LLM local opcional (ADR-006). Decide solo si la categoría más probable llega al umbral,
 * supera a las demás opciones, incluida `abstencion`, y responde a tiempo. Si el LLM no está disponible, falla o
 * tarda demasiado, se abstiene y la cadena se queda con lo que decidieron los niveles anteriores.
 */
export function createLocalLlmLevel(options: LocalLlmOptions): (prompt: MaskedText) => Promise<QueryCategory | undefined> {
  const { decide, minScore = MIN_LOCAL_SCORE, timeoutMs = LOCAL_TIMEOUT_MS } = options;
  return async (prompt) => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => { controller.abort(); resolve(undefined); }, timeoutMs);
    });
    try {
      const probabilities = await Promise.race([decide(prompt, controller.signal), timeout]);
      return probabilities === undefined ? undefined : winner(probabilities, minScore);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  };
}
