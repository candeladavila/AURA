import { samePair, type ModelPair } from "../chat/pairChooser";
import type { QueryCategory } from "./categories";

export type Tier = "alta" | "economica";

export interface ModelProfile extends ModelPair {
  readonly tier: Tier;
  /** USD por millón de tokens: entrada más salida (docs/hu12-diseno-enrutamiento.md#política-de-selección-de-hu12-t02). */
  readonly cost: number;
}

/**
 * Gama y coste de cada modelo del catálogo. Tarifas consultadas el 5 y el 7 de diciembre de 2026
 * (docs/investigacion/modelos-precios-capacidades.md); en DeepSeek, la tarifa punta. Hay que actualizarlas cuando cambien.
 */
export const MODEL_PROFILES: readonly ModelProfile[] = [
  { providerId: "openai", model: "gpt-4.1", tier: "alta", cost: 10 },
  { providerId: "openai", model: "gpt-4.1-mini", tier: "economica", cost: 2 },
  { providerId: "anthropic", model: "claude-sonnet-5", tier: "alta", cost: 12 },
  { providerId: "anthropic", model: "claude-haiku-4-5-20251001", tier: "economica", cost: 6 },
  { providerId: "gemini", model: "gemini-3.6-flash", tier: "alta", cost: 4.5 },
  { providerId: "gemini", model: "gemini-3.5-flash-lite", tier: "economica", cost: 2.8 },
  { providerId: "groq", model: "openai/gpt-oss-120b", tier: "alta", cost: 1.04 },
  { providerId: "groq", model: "openai/gpt-oss-20b", tier: "economica", cost: 0.53 },
  { providerId: "deepseek", model: "deepseek-v4-pro", tier: "alta", cost: 5.28 },
  { providerId: "deepseek", model: "deepseek-flash", tier: "economica", cost: 1.5 },
];

const TIER_FOR: Readonly<Record<QueryCategory, Tier>> = {
  depuracion: "alta",
  implementacion: "alta",
  pruebas: "economica",
  explicacion: "economica",
};

/**
 * Elige la pareja para una categoría entre las disponibles (RF-08): la gama según la categoría y, dentro de ella,
 * la más barata. Con el mismo coste gana la primera disponible. Si no hay ninguna de la gama, devuelve `undefined`
 * y se usa la pareja manual; no se cambia de gama.
 */
export function choosePairFor(category: QueryCategory, available: readonly ModelPair[]): ModelPair | undefined {
  let best: ModelProfile | undefined;
  for (const candidate of available) {
    const profile = MODEL_PROFILES.find((entry) => samePair(entry, candidate));
    if (profile?.tier !== TIER_FOR[category]) continue;
    if (!best || profile.cost < best.cost) best = profile;
  }
  return best && { providerId: best.providerId, model: best.model };
}
