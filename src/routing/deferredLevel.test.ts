import { describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { createDeferredLevel } from "./deferredLevel";
import type { Classify } from "./levelChain";

const prompt = "Explica qué hace <SECRET_req-1_1>" as MaskedText;

function controllable() {
  let resolve: (level: Classify) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const prepare = vi.fn(() => new Promise<Classify>((ok, fail) => { resolve = ok; reject = fail; }));
  return { prepare, resolve: (level: Classify) => resolve(level), reject: (error: Error) => reject(error) };
}

describe("nivel que se prepara en segundo plano (#122)", () => {
  it("se abstiene sin esperar mientras se prepara y empieza a prepararse con la primera consulta", async () => {
    const { prepare } = controllable();
    const level = createDeferredLevel(prepare);

    expect(prepare).not.toHaveBeenCalled();
    expect(await level(prompt)).toBeUndefined();
    expect(prepare).toHaveBeenCalledOnce();
  });

  it("cuando termina de prepararse, clasifica con el nivel preparado", async () => {
    const { prepare, resolve } = controllable();
    const level = createDeferredLevel(prepare);
    await level(prompt);
    const ready = vi.fn<Classify>(() => "explicacion");
    resolve(ready);
    await Promise.resolve();

    expect(await level(prompt)).toBe("explicacion");
    expect(ready).toHaveBeenCalledWith(prompt);
  });

  it("no empieza otra preparación mientras hay una en curso", async () => {
    const { prepare } = controllable();
    const level = createDeferredLevel(prepare);

    await Promise.all([level(prompt), level(prompt), level(prompt)]);

    expect(prepare).toHaveBeenCalledOnce();
  });

  it("si la preparación falla, se abstiene y la reintenta con la siguiente consulta", async () => {
    const first = controllable();
    const prepare = vi.fn(first.prepare).mockImplementationOnce(first.prepare);
    const level = createDeferredLevel(prepare);
    await level(prompt);
    first.reject(new Error("descarga fallida"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(await level(prompt)).toBeUndefined();
    expect(prepare).toHaveBeenCalledTimes(2);
  });
});
