import type { MaskedText } from "../masking/mask-secrets";
import type { QueryCategory } from "./categories";

/** Nivel 0 del enrutador: reglas por palabras (ADR-006). Devuelve `undefined` si se abstiene. */
export function classifyByRules(_prompt: MaskedText): QueryCategory | undefined {
  return undefined;
}
