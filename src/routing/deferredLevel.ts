import type { Classify } from "./levelChain";

/** Nivel que necesita prepararse antes de clasificar (descargar y cargar el modelo del nivel 1, #122). */
export function createDeferredLevel(_prepare: () => Promise<Classify>): Classify {
  return () => undefined;
}
