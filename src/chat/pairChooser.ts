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

export function samePair(left: ModelPair, right: ModelPair): boolean {
  return left.providerId === right.providerId && left.model === right.model;
}

/**
 * Elige la pareja de un envío en modo automático. Si el enrutador no decide, falla o elige una pareja
 * que no está disponible, se usa la pareja manual (ADR-006).
 */
export async function resolveAutoPair(
  choose: ChoosePair,
  maskedPrompt: MaskedText,
  availablePairs: readonly ModelPair[],
  manual: ModelPair,
): Promise<ResolvedPair> {
  let choice: AutoChoice | undefined;
  try {
    choice = await choose(maskedPrompt, availablePairs);
  } catch {
    return { pair: manual };
  }
  if (!choice) return { pair: manual };
  const chosen = choice;
  if (!availablePairs.some((pair) => samePair(pair, chosen))) return { pair: manual };
  return { pair: { providerId: chosen.providerId, model: chosen.model }, level: chosen.level };
}
