import type { ModelPair } from "../chat/pairChooser";
import type { QueryCategory } from "./categories";

export type Tier = "alta" | "economica";

export interface ModelProfile extends ModelPair {
  readonly tier: Tier;
  /** USD por millón de tokens: entrada más salida (docs/hu12-diseno-enrutamiento.md#política-de-selección-de-hu12-t02). */
  readonly cost: number;
}

export const MODEL_PROFILES: readonly ModelProfile[] = [];

/** Elige la pareja para una categoría entre las disponibles (RF-08). `undefined` si no hay candidata. */
export function choosePairFor(_category: QueryCategory, _available: readonly ModelPair[]): ModelPair | undefined {
  return undefined;
}
