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

  it("devuelve sin cambios un prompt al que no se le puede aplicar ninguna regla", async () => {
    const prompt = masked("Explica este error.\n\nPropón una solución.");

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "no_opportunity",
    });
  });

  it("reduce a una línea vacía varias líneas vacías seguidas entre párrafos de prosa", async () => {
    const prompt = masked("Explica este error.\n\n\n\nPropón una solución.");
    const optimized = "Explica este error.\n\nPropón una solución.";

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "optimized", original: prompt, optimized,
      tokens: { before: prompt.length, after: optimized.length, counterId: "prueba-caracteres", estimate: true },
    });
  });

  it("elimina los espacios y tabuladores al final de una línea de prosa", async () => {
    const prompt = masked("Explica este error. \t\n\nPropón una solución.  ");

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe("Explica este error.\n\nPropón una solución.");
  });

  it("conserva los espacios finales que marcan un salto de línea de Markdown", async () => {
    const prompt = masked("Primera línea  \nSegunda línea\n\n\nFin.");

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe("Primera línea  \nSegunda línea\n\nFin.");
  });
});
