import type { ChoosePair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import type { Classification } from "./levelChain";
import { choosePairFor } from "./pairPolicy";

export interface AutoRouterOptions {
  /** Ajuste `aura.routing.experimental`: sin él, el enrutador nunca decide (ADR-006). */
  readonly isEnabled: () => boolean;
  readonly classify: (prompt: MaskedText) => Promise<Classification | undefined>;
}

/**
 * Enrutador del modo automático (HU12-T02) con el contrato `ChoosePair` de HU07. Lee el ajuste experimental
 * en cada envío; si está desactivado, ningún nivel clasifica y se usa la pareja manual. Si un nivel clasifica,
 * elige la pareja con la política de HU12-T02 y devuelve el nivel que decidió.
 */
export function createAutoRouter(options: AutoRouterOptions): ChoosePair {
  return async (prompt, available) => {
    if (!options.isEnabled()) return undefined;
    const classification = await options.classify(prompt);
    if (!classification) return undefined;
    const pair = choosePairFor(classification.category, available);
    return pair && { ...pair, level: classification.level };
  };
}
