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
 * Nivel 1 completo (#122): la primera consulta prepara el nivel en segundo plano. Descarga y comprueba el modelo,
 * lo carga y calcula los vectores de las referencias; solo entonces el nivel queda listo y clasifica con KNN.
 * Mientras se prepara, o si algo falla, se abstiene sin hacer esperar al envío y lo reintenta en la siguiente consulta.
 */
export function createMiniLmLevel(options: MiniLmLevelOptions): Classify {
  const { directory, ensure = ensureModelFiles, load = loadMiniLm, references = KNN_REFERENCES } = options;
  return createDeferredLevel(async () => {
    const embed = load(await ensure({ directory }));
    // Calcular aquí las referencias carga también la sesión del modelo; un fallo hace que se reintente la preparación.
    const vectors = new Map<string, readonly number[]>();
    for (const { text } of references) vectors.set(text, await embed(text));
    const prepared: Embed = (text) => {
      const vector = vectors.get(text);
      return vector ? Promise.resolve(vector) : embed(text);
    };
    return createKnnLevel({ embed: prepared, references });
  });
}
