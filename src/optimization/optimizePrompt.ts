import type { MaskedText } from "../masking/mask-secrets";
import type { ModelPair } from "../chat/pairChooser";
import { sameMarkers } from "./markers";
import { applyRules } from "./promptRules";

/** Cuenta tokens de un texto enmascarado para una pareja concreta. */
export interface TokenCounter {
  /** Nombre y versión del contador, para poder repetir la medición (HU05-T06). */
  readonly id: string;
  /** `true` si el número es una estimación y no el conteo del proveedor. */
  readonly estimate: boolean;
  count(text: MaskedText): Promise<number>;
}

/** Devuelve el contador de la pareja, o nada si no hay uno apropiado. */
export type CounterFor = (pair: ModelPair) => TokenCounter | undefined;

export interface OptimizationInput {
  /** Prompt original, ya enmascarado por `ChatHistory`. */
  readonly prompt: MaskedText;
  /** Pareja a la que se enviará, ya resuelta (manual o elegida por el enrutador). */
  readonly pair: ModelPair;
}

export interface TokenMeasure {
  readonly before: number;
  readonly after: number;
  readonly counterId: string;
  readonly estimate: boolean;
}

export type UnchangedReason = "empty" | "no_opportunity" | "unsafe" | "no_reduction" | "no_counter";

export type OptimizationResult =
  | { readonly status: "optimized"; readonly original: MaskedText; readonly optimized: MaskedText; readonly tokens: TokenMeasure }
  | { readonly status: "unchanged"; readonly original: MaskedText; readonly optimized: MaskedText; readonly reason: UnchangedReason; readonly tokens?: TokenMeasure }
  | { readonly status: "failed"; readonly original: MaskedText; readonly optimized: MaskedText };

/** Optimiza un prompt enmascarado con las reglas de HU05-T01 (ADR-011). Diseño en docs/hu05-modulo-optimizacion.md. */
export async function optimizePrompt(input: OptimizationInput, counterFor: CounterFor): Promise<OptimizationResult> {
  try {
    return await optimize(input, counterFor);
  } catch {
    // Nunca rechaza la promesa: el llamador envía el original y avisa con O-01 (HU05-T05).
    return { status: "failed", original: input.prompt, optimized: input.prompt };
  }
}

async function optimize(input: OptimizationInput, counterFor: CounterFor): Promise<OptimizationResult> {
  const { prompt, pair } = input;
  if (prompt === "") return { status: "unchanged", original: prompt, optimized: prompt, reason: "empty" };
  const candidate = applyRules(prompt) as MaskedText | undefined;
  if (candidate === undefined) return { status: "unchanged", original: prompt, optimized: prompt, reason: "unsafe" };
  if (candidate === prompt) return { status: "unchanged", original: prompt, optimized: prompt, reason: "no_opportunity" };
  if (!sameMarkers(prompt, candidate)) return { status: "unchanged", original: prompt, optimized: prompt, reason: "unsafe" };
  const counter = counterFor(pair);
  const tokens = counter && await measure(counter, prompt, candidate);
  if (tokens === undefined) return { status: "unchanged", original: prompt, optimized: prompt, reason: "no_counter" };
  if (tokens.after >= tokens.before) return { status: "unchanged", original: prompt, optimized: prompt, reason: "no_reduction", tokens };
  return { status: "optimized", original: prompt, optimized: candidate, tokens };
}

/** Cuenta la entrada y el candidato con el mismo contador; `undefined` si el contador falla. */
async function measure(counter: TokenCounter, prompt: MaskedText, candidate: MaskedText): Promise<TokenMeasure | undefined> {
  try {
    return { before: await counter.count(prompt), after: await counter.count(candidate), counterId: counter.id, estimate: counter.estimate };
  } catch {
    return undefined;
  }
}
