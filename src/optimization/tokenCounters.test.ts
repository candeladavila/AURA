import { describe, expect, it } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { tokenCounterFor } from "./tokenCounters";

const masked = (text: string) => text as MaskedText;

describe("tokenCounterFor (HU05-T03, O-S4)", () => {
  it("cuenta de forma exacta los tokens de los modelos de OpenAI", async () => {
    const counter = tokenCounterFor({ providerId: "openai", model: "gpt-4.1" });

    expect(counter).toMatchObject({ id: "gpt-tokenizer@4.1.2/o200k_base", estimate: false });
    expect(await counter?.count(masked("hello world"))).toBe(2);
  });

  it.each(["anthropic", "gemini", "groq", "deepseek"])("da una estimación identificada como tal para %s", async (providerId) => {
    const counter = tokenCounterFor({ providerId, model: "modelo-inventado" });

    expect(counter).toMatchObject({ id: "gpt-tokenizer@4.1.2/o200k_base", estimate: true });
    expect(await counter?.count(masked("hello world"))).toBe(2);
  });

  it("cuenta como texto normal los tokens especiales que escribe el usuario", async () => {
    const counter = tokenCounterFor({ providerId: "openai", model: "gpt-4.1" });

    const special = await counter?.count(masked("fin <|endoftext|> fin"));

    expect(special).toBeGreaterThan(0);
    expect(special).toBe(await counter?.count(masked("fin < |endoftext|> fin")));
  });
});
