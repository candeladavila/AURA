import { describe, expect, it } from "vitest";
import type { ModelPair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import { optimizePrompt } from "./optimizePrompt";
import { tokenCounterFor } from "./tokenCounters";

/** Prompts de ejemplo inventados, con marcadores como los que genera el enmascarador. */
const examples: Record<string, string> = {
  "prosa con espacios finales": "Explica por qué falla la conexión.   \n\n\n\nPropón una solución con <SECRET_0b1c2d3e-0000-4000-8000-000000000001_1>.  ",
  "prosa con líneas vacías": "Resume el informe.\n\n\n\n\nUsa un tono formal.",
  "código": "Revisa este código:\n\n```ts\nconst key = \"<SECRET_0b1c2d3e-0000-4000-8000-000000000001_1>\";  \n\n\nconnect(key);\n```",
  "Markdown": "# Tarea  \n\n- Paso uno  \n- Paso dos\n\n| a | b |\n| - | - |\n\n> Nota  ",
  "JSON": "{\n  \"token\": \"<SECRET_1>\",  \n\n\n  \"retry\": 3\n}",
  "marcadores repetidos": "Compara <SECRET_0b1c2d3e-0000-4000-8000-000000000001_1> y <SECRET_0b1c2d3e-0000-4000-8000-000000000001_2>.  \n\n\nOtra vez <SECRET_0b1c2d3e-0000-4000-8000-000000000001_1>.  ",
  "vacío": "",
};
const markers = (text: string) => text.match(/<SECRET_[^<>\s]*>/g) ?? [];
const pairs: ModelPair[] = [{ providerId: "openai", model: "gpt-4.1" }, { providerId: "anthropic", model: "claude-sonnet-5" }];

describe.each(pairs)("prompts de ejemplo con $providerId (criterios de aceptación de HU05-T03)", (pair) => {
  const counter = tokenCounterFor(pair);

  it.each(Object.entries(examples))("%s: no tiene más tokens que el original y conserva los marcadores", async (_name, text) => {
    const prompt = text as MaskedText;

    const result = await optimizePrompt({ prompt, pair }, tokenCounterFor);

    expect(await counter?.count(result.optimized)).toBeLessThanOrEqual(await counter?.count(prompt) ?? -1);
    expect(markers(result.optimized)).toEqual(markers(prompt));
  });

  it("optimiza la prosa con espacios finales", async () => {
    const prompt = examples["prosa con espacios finales"] as MaskedText;

    expect((await optimizePrompt({ prompt, pair }, tokenCounterFor)).status).toBe("optimized");
  });
});
