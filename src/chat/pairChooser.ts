import type { MaskedText } from "../masking/mask-secrets";

/** Pareja de proveedor y modelo a la que se envía un prompt. */
export interface ModelPair {
  readonly providerId: string;
  readonly model: string;
}

/** Nivel del enrutador que tomó la decisión (ADR-006). */
export type RoutingLevel = 0 | 1 | 2;

/** Pareja elegida por el enrutador del modo automático. */
export interface AutoChoice extends ModelPair {
  readonly level: RoutingLevel;
}

/**
 * Enrutador del modo automático (HU12-T02). Recibe el prompt ya enmascarado y las parejas disponibles,
 * y devuelve la pareja elegida o nada si ningún nivel decide con confianza.
 */
export type ChoosePair = (maskedPrompt: MaskedText, availablePairs: readonly ModelPair[]) => Promise<AutoChoice | undefined>;

export interface ResolvedPair {
  readonly pair: ModelPair;
  readonly level?: RoutingLevel;
}

export async function resolveAutoPair(
  _choose: ChoosePair,
  _maskedPrompt: MaskedText,
  _availablePairs: readonly ModelPair[],
  _manual: ModelPair,
): Promise<ResolvedPair> {
  return { pair: { providerId: "", model: "" } };
}
