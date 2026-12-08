import { describe, expect, it, vi } from "vitest";
import type { ModelPair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import { createAutoRouter } from "./autoRouter";
import type { Classification } from "./levelChain";

const prompt = "Explica qué hace <SECRET_req-1_1>" as MaskedText;
const gpt41: ModelPair = { providerId: "openai", model: "gpt-4.1" };
const gpt41mini: ModelPair = { providerId: "openai", model: "gpt-4.1-mini" };
const available = [gpt41, gpt41mini];
const classified = (classification: Classification | undefined) => vi.fn(async () => classification);

describe("enrutador del modo automático (HU12-T02)", () => {
  it("con el ajuste experimental desactivado no decide ni clasifica", async () => {
    const classify = classified({ category: "explicacion", level: 0 });

    expect(await createAutoRouter({ isEnabled: () => false, classify })(prompt, available)).toBeUndefined();
    expect(classify).not.toHaveBeenCalled();
  });

  it("con el ajuste activado elige la pareja de la categoría con el nivel que decidió", async () => {
    const classify = classified({ category: "explicacion", level: 1 });

    expect(await createAutoRouter({ isEnabled: () => true, classify })(prompt, available))
      .toEqual({ ...gpt41mini, level: 1 });
    expect(classify).toHaveBeenCalledWith(prompt);
  });

  it("lee el ajuste en cada envío", async () => {
    let enabled = false;
    const router = createAutoRouter({ isEnabled: () => enabled, classify: classified({ category: "depuracion", level: 0 }) });

    expect(await router(prompt, available)).toBeUndefined();
    enabled = true;
    expect(await router(prompt, available)).toEqual({ ...gpt41, level: 0 });
  });

  it("no decide si ningún nivel clasifica la consulta", async () => {
    expect(await createAutoRouter({ isEnabled: () => true, classify: classified(undefined) })(prompt, available)).toBeUndefined();
  });

  it("no decide si no hay pareja disponible de la gama de la categoría", async () => {
    const router = createAutoRouter({ isEnabled: () => true, classify: classified({ category: "depuracion", level: 0 }) });

    expect(await router(prompt, [gpt41mini])).toBeUndefined();
  });
});
