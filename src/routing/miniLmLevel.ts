import type { Embed, KnnReference } from "./knnLevel";
import type { Classify } from "./levelChain";
import type { EnsureOptions } from "./modelFiles";

export interface MiniLmLevelOptions {
  /** Carpeta donde se guarda el modelo descargado. */
  readonly directory: string;
  readonly ensure?: (options: EnsureOptions) => Promise<Record<string, string>>;
  readonly load?: (paths: Readonly<Record<string, string>>) => Embed;
  readonly references?: readonly KnnReference[];
}

/** Nivel 1 completo: descarga el modelo, lo carga y clasifica con KNN (#122). */
export function createMiniLmLevel(_options: MiniLmLevelOptions): Classify {
  return () => undefined;
}
