import type { MaskedText } from "../masking/mask-secrets";
import type { QueryCategory } from "./categories";

/** Genera el vector de un texto. El runtime real (ONNX y MiniLM) queda para una tarea posterior. */
export type Embed = (text: string) => Promise<readonly number[]>;

export interface KnnReference {
  readonly text: string;
  readonly category: QueryCategory;
}

/** Umbrales experimentales de HU12-T01 (docs/hu12-diseno-enrutamiento.md#secuencia-y-umbrales). */
export const MIN_SIMILARITY = 0;
export const MIN_MARGIN = 0;

export interface KnnOptions {
  readonly embed: Embed;
  readonly references: readonly KnnReference[];
  readonly minSimilarity?: number;
  readonly minMargin?: number;
}

/** Nivel 1 del enrutador: embeddings y KNN (ADR-006). Devuelve `undefined` si se abstiene. */
export function createKnnLevel(_options: KnnOptions): (prompt: MaskedText) => Promise<QueryCategory | undefined> {
  return async () => undefined;
}
