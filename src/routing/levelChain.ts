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

/** Proxy de niveles del enrutador (RNF-08). */
export function createLevelChain(_levels: readonly ChainLevel[]): (prompt: MaskedText) => Promise<Classification | undefined> {
  return async () => undefined;
}
