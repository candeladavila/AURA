import type { LocalDecide } from "./localLlmLevel";
import { ABSTAIN_OPTION } from "./localLlmLevel";

/** Solo el servidor local: el prompt nunca sale del equipo para clasificarse (ADR-006). */
export const OLLAMA_URL = "http://127.0.0.1:11434/v1/systemone";

export interface OllamaOptions {
  /** Modelo de decisión instalado en local, p. ej. `nimble`. */
  readonly model: string;
  readonly fetch?: typeof globalThis.fetch;
}

const QUESTION = "categoria";

const CRITERIA = {
  depuracion: "Encontrar o corregir un error o un fallo",
  implementacion: "Escribir código nuevo o ampliar el existente",
  pruebas: "Escribir, ejecutar o revisar pruebas",
  explicacion: "Explicar un concepto o el funcionamiento de algo",
  [ABSTAIN_OPTION]: "Ninguna de las anteriores, varias a la vez o no se puede saber",
};

/** Error sin el contenido de la respuesta de Ollama, que podría repetir el prompt. */
class OllamaError extends Error {
  constructor(reason: string) {
    super(`El LLM local no respondió: ${reason}.`);
  }
}

function readProbabilities(body: unknown): Record<string, number> {
  const probabilities: unknown = (body as { answers?: Record<string, { probabilities?: unknown }> } | null)
    ?.answers?.[QUESTION]?.probabilities;
  if (typeof probabilities !== "object" || probabilities === null) throw new OllamaError("respuesta sin probabilidades");
  return Object.fromEntries(Object.entries(probabilities).map(([option, score]) => [option, Number(score)]));
}

/**
 * Adaptador del nivel 2 a Ollama en `localhost` (https://docs.ollama.com/capabilities/decision). Hace una pregunta
 * de elección con las cuatro categorías y la abstención, y devuelve la probabilidad de cada opción.
 */
export function createOllamaDecide(options: OllamaOptions): LocalDecide {
  const fetch = options.fetch ?? globalThis.fetch;
  return async (prompt, signal) => {
    if (options.model.endsWith(":cloud")) throw new OllamaError("los modelos en la nube no se admiten");
    const response = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: options.model,
        state: prompt,
        questions: {
          [QUESTION]: { type: "choice", instructions: "¿Qué pide esta consulta de programación?", criteria: CRITERIA },
        },
      }),
      signal,
    });
    if (!response.ok) throw new OllamaError(`estado ${response.status}`);
    return readProbabilities(await response.json().catch(() => undefined));
  };
}
