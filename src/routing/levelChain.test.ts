import { describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { createLevelChain, type Classify } from "./levelChain";

const prompt = "Revisa <SECRET_req-1_1>" as MaskedText;
const abstains: Classify = () => undefined;

describe("cadena de niveles del enrutador (HU12-T02, RNF-08)", () => {
  it("se detiene en el primer nivel que decide y no consulta los siguientes", async () => {
    const level2 = vi.fn<Classify>(() => "pruebas");
    const chain = createLevelChain([
      { level: 0, classify: abstains },
      { level: 1, classify: async () => "depuracion" as const },
      { level: 2, classify: level2 },
    ]);

    expect(await chain(prompt)).toEqual({ category: "depuracion", level: 1 });
    expect(level2).not.toHaveBeenCalled();
  });

  it("pasa a cada nivel el prompt enmascarado, en orden", async () => {
    const calls: number[] = [];
    const record = (level: number): Classify => (received) => { expect(received).toBe(prompt); calls.push(level); return undefined; };

    await createLevelChain([{ level: 0, classify: record(0) }, { level: 1, classify: record(1) }, { level: 2, classify: record(2) }])(prompt);

    expect(calls).toEqual([0, 1, 2]);
  });

  it("no decide si todos los niveles se abstienen", async () => {
    expect(await createLevelChain([{ level: 0, classify: abstains }, { level: 1, classify: abstains }])(prompt)).toBeUndefined();
  });

  it("si un nivel falla, sigue con el siguiente", async () => {
    const chain = createLevelChain([
      { level: 1, classify: async () => { throw new Error("fallo del nivel"); } },
      { level: 2, classify: () => "explicacion" },
    ]);

    expect(await chain(prompt)).toEqual({ category: "explicacion", level: 2 });
  });

  it("sin niveles no decide", async () => {
    expect(await createLevelChain([])(prompt)).toBeUndefined();
  });
});
