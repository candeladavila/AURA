import type { ProviderView } from "../providers/providersService";
import type { ModelPair } from "./pairChooser";

/** Opción del selector: una pareja de proveedor y modelo, con su disponibilidad. */
export interface PairOption extends ModelPair {
  readonly providerName: string;
  readonly available: boolean;
  readonly reason?: string;
}

export function listPairOptions(
  _providers: readonly ProviderView[],
  _chatEndpoints: Readonly<Record<string, string>>,
): PairOption[] {
  return [];
}
