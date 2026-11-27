import { describe, expect, it } from "vitest";
import { maskApiKey } from "./maskApiKey";

const MASK = "••••••••";
const fakeKey = (length: number) => "sk-test-FAKE-".padEnd(length - 4, "0") + "a1b2";

describe("maskApiKey (CP-06, CP-07)", () => {
  it("muestra 8 puntos y los 4 últimos caracteres de una clave de 16 o más", () => {
    const key = fakeKey(32);

    const masked = maskApiKey(key);

    expect(masked).toBe(`${MASK}a1b2`);
    expect(masked).not.toContain(key.slice(0, -4));
  });

  it.each([16, 40, 120])("devuelve siempre la misma longitud (clave de %i caracteres)", (length) => {
    expect(maskApiKey(fakeKey(length))).toHaveLength(MASK.length + 4);
  });

  it.each(["", "abc", "sk-test-FAKE-12"])("no muestra ningún carácter de una clave de menos de 16 (%j)", (key) => {
    expect(maskApiKey(key)).toBe(MASK);
  });
});
