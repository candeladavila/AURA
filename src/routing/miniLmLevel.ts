import { createDeferredLevel } from "./deferredLevel";
import { createKnnLevel, type Embed, type KnnReference } from "./knnLevel";
import { KNN_REFERENCES } from "./knnReferences";
import type { Classify } from "./levelChain";
import { loadMiniLm } from "./miniLmEmbed";
import { ensureModelFiles, type EnsureOptions } from "./modelFiles";

export interface MiniLmLevelOptions {
  /** Carpeta donde se guarda el modelo descargado. */
  readonly directory: string;
  readonly ensure?: (options: EnsureOptions) => Promise<Record<string, string>>;
  readonly load?: (paths: Readonly<Record<string, string>>) => Embed;
  readonly references?: readonly KnnReference[];
}

/**
 * Nivel 1 completo (#122): la primera consulta descarga y comprueba el modelo en segundo plano; cuando está listo,
 * lo carga y clasifica con KNN sobre las referencias del corpus v4. Hasta entonces, o si falla, se abstiene.
 */
export function createMiniLmLevel(options: MiniLmLevelOptions): Classify {
  const { directory, ensure = ensureModelFiles, load = loadMiniLm, references = KNN_REFERENCES } = options;
  return createDeferredLevel(async () => createKnnLevel({ embed: load(await ensure({ directory })), references }));
}
