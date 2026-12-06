import { describe, expect, it } from "vitest";
import type { ModelPair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import { optimizePrompt, type CounterFor, type TokenCounter } from "./optimizePrompt";

const pair: ModelPair = { providerId: "openai", model: "gpt-4.1" };

/** Contador de prueba: un token por carácter. */
const byCharacter: TokenCounter = { id: "prueba-caracteres", estimate: true, count: async (text) => text.length };
const counterFor: CounterFor = () => byCharacter;

const masked = (text: string) => text as MaskedText;

describe("optimizePrompt (HU05-T03)", () => {
  it("devuelve sin cambios un prompt vacío", async () => {
    const prompt = masked("");

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "empty",
    });
  });
});
