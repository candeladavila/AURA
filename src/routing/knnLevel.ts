import type { MaskedText } from "../masking/mask-secrets";
import type { QueryCategory } from "./categories";

/** Genera el vector de un texto. El runtime real (ONNX y MiniLM) queda para una tarea posterior. */
export type Embed = (text: string) => Promise<readonly number[]>;

export interface KnnReference {
  readonly text: string;
  readonly category: QueryCategory;
}

/** Umbrales experimentales de HU12-T01 (docs/hu12-diseno-enrutamiento.md#secuencia-y-umbrales). */
export const MIN_SIMILARITY = 0.6765026169656927;
export const MIN_MARGIN = 0.24152580220061282;

export interface KnnOptions {
  readonly embed: Embed;
  readonly references: readonly KnnReference[];
  readonly minSimilarity?: number;
  readonly minMargin?: number;
}

/** Los marcadores de secreto son opacos: todos se ven igual para que su identificador no cambie el vector. */
const MARKER = /<SECRET_[^<>\s]*>/g;

function cosine(left: readonly number[], right: readonly number[]): number {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (const [index, value] of left.entries()) {
    const other = right[index] ?? 0;
    dot += value * other;
    leftNorm += value * value;
    rightNorm += other * other;
  }
  return leftNorm === 0 || rightNorm === 0 ? 0 : dot / Math.sqrt(leftNorm * rightNorm);
}

/**
 * Nivel 1 del enrutador: embeddings y KNN con un vecino (ADR-006). Decide la categoría de la referencia más
 * parecida solo si su similitud y su margen frente a la mejor referencia de otra categoría llegan a los umbrales.
 * Devuelve `undefined` si se abstiene o si falla el generador de embeddings.
 */
export function createKnnLevel(options: KnnOptions): (prompt: MaskedText) => Promise<QueryCategory | undefined> {
  const { embed, references, minSimilarity = MIN_SIMILARITY, minMargin = MIN_MARGIN } = options;
  let embedded: Promise<(readonly number[])[]> | undefined;
  return async (prompt) => {
    try {
      embedded ??= Promise.all(references.map(({ text }) => embed(text)));
      const vectors = await embedded.catch((error: unknown) => { embedded = undefined; throw error; });
      const query = await embed(prompt.replace(MARKER, "<SECRET>"));
      const best = new Map<QueryCategory, number>();
      for (const [index, { category }] of references.entries()) {
        const similarity = cosine(query, vectors[index] ?? []);
        best.set(category, Math.max(best.get(category) ?? -Infinity, similarity));
      }
      const [first, second] = [...best.entries()].sort(([, a], [, b]) => b - a);
      if (!first) return undefined;
      const margin = first[1] - (second?.[1] ?? -1);
      return first[1] >= minSimilarity && margin >= minMargin ? first[0] : undefined;
    } catch {
      return undefined;
    }
  };
}
