import type { Embed } from "./knnLevel";

/** Lo que el generador necesita del modelo: los nombres de sus entradas y una ejecución. */
export interface EmbeddingSession {
  readonly inputNames: readonly string[];
  run(feeds: Record<string, { data: BigInt64Array; dims: readonly number[] }>): Promise<{ data: Float32Array; dims: readonly number[] }>;
}

export interface EmbeddingTokenizer {
  encode(text: string): { ids: readonly number[] };
}

export interface MiniLmOptions {
  readonly loadSession: () => Promise<EmbeddingSession>;
  readonly loadTokenizer: () => Promise<EmbeddingTokenizer>;
}

/** Máximo de tokens por consulta, como en la evaluación de HU12-T01. */
export const MAX_TOKENS = 0;

/** Generador de embeddings del nivel 1 con MiniLM (ADR-006). */
export function createMiniLmEmbed(_options: MiniLmOptions): Embed {
  return async () => [];
}

/** Generador con el runtime nativo y los archivos descargados (`ensureModelFiles`). */
export function loadMiniLm(_paths: Readonly<Record<string, string>>): Embed {
  return async () => [];
}
