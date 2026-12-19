import { describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { resolveAutoPair, type ChoosePair, type ModelPair } from "./pairChooser";

const maskedPrompt = "Revisa AWS=<SECRET_req-1_1>" as MaskedText;
const openai: ModelPair = { providerId: "openai", model: "gpt-4.1" };
const anthropic: ModelPair = { providerId: "anthropic", model: "claude-sonnet-5" };
const available = [openai, anthropic];

describe("contrato del enrutador del modo automático (HU07 ↔ HU12)", () => {
  it("pasa al enrutador solo el prompt enmascarado y las parejas disponibles", async () => {
    const choose = vi.fn<ChoosePair>(async () => undefined);

    await resolveAutoPair(choose, maskedPrompt, available, openai);

    expect(choose).toHaveBeenCalledExactlyOnceWith(maskedPrompt, available);
  });

  it("usa la pareja que elige el enrutador si está disponible, con el nivel que decidió", async () => {
    const choose: ChoosePair = async () => ({ ...anthropic, level: 1 });

    expect(await resolveAutoPair(choose, maskedPrompt, available, openai)).toEqual({ pair: anthropic, level: 1 });
  });

  it("usa la pareja manual si el enrutador no decide", async () => {
    const choose: ChoosePair = async () => undefined;

    expect(await resolveAutoPair(choose, maskedPrompt, available, openai)).toEqual({ pair: openai });
  });

  it("usa la pareja manual si el enrutador elige una pareja que no está disponible", async () => {
    const choose: ChoosePair = async () => ({ providerId: "groq", model: "llama-inventado", level: 0 });

    expect(await resolveAutoPair(choose, maskedPrompt, available, openai)).toEqual({ pair: openai });
  });

  it("usa la pareja manual si el enrutador falla", async () => {
    const choose: ChoosePair = async () => { throw new Error("fallo del enrutador"); };

    expect(await resolveAutoPair(choose, maskedPrompt, available, openai)).toEqual({ pair: openai });
  });

  it("devuelve solo el proveedor y el modelo de la pareja elegida, sin otros campos", async () => {
    const choose = (async () => ({ ...anthropic, level: 2, extra: "no se copia" })) as ChoosePair;

    expect(await resolveAutoPair(choose, maskedPrompt, available, openai)).toStrictEqual({ pair: anthropic, level: 2 });
  });
});
