import type { RoutingLevel } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import type { QueryCategory } from "./categories";

/** Un nivel clasifica la consulta o se abstiene con `undefined`. */
export type Classify = (prompt: MaskedText) => QueryCategory | undefined | Promise<QueryCategory | undefined>;

export interface ChainLevel {
  readonly level: RoutingLevel;
  readonly classify: Classify;
}

export interface Classification {
  readonly category: QueryCategory;
  readonly level: RoutingLevel;
}

/**
 * Proxy de niveles del enrutador (RNF-08): consulta los niveles en orden y se detiene en el primero que decide.
 * Un nivel que falla cuenta como abstención. Si ninguno decide, devuelve `undefined`.
 */
export function createLevelChain(levels: readonly ChainLevel[]): (prompt: MaskedText) => Promise<Classification | undefined> {
  return async (prompt) => {
    for (const { level, classify } of levels) {
      const category = await Promise.resolve().then(() => classify(prompt)).catch(() => undefined);
      if (category !== undefined) return { category, level };
    }
    return undefined;
  };
}
