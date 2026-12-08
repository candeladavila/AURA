import type { ChoosePair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import type { Classification } from "./levelChain";

export interface AutoRouterOptions {
  /** Ajuste `aura.routing.experimental`: sin él, el enrutador nunca decide (ADR-006). */
  readonly isEnabled: () => boolean;
  readonly classify: (prompt: MaskedText) => Promise<Classification | undefined>;
}

/** Enrutador del modo automático (HU12-T02) con el contrato `ChoosePair` de HU07. */
export function createAutoRouter(_options: AutoRouterOptions): ChoosePair {
  return async () => undefined;
}
