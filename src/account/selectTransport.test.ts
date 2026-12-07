import { describe, expect, it } from "vitest";
import { selectTransport, transportKind, type HttpSettings } from "./selectTransport";

const settings = (fetchAdditionalSupport: unknown): HttpSettings => ({ get: () => fetchAdditionalSupport });

describe("elección del transporte según VS Code", () => {
  it("usa fetch cuando VS Code lo adapta a los certificados del sistema (http.fetchAdditionalSupport)", () => {
    expect(transportKind(settings(true))).toBe("fetch");
  });

  it.each([
    ["no existe el ajuste (VS Code 1.95)", undefined],
    ["el usuario lo ha desactivado", false],
  ])("usa node:https cuando %s", (_case, value) => {
    expect(transportKind(settings(value))).toBe("node:https");
  });

  it("devuelve un transporte utilizable en los dos casos", () => {
    expect(selectTransport(settings(true))).toBeTypeOf("function");
    expect(selectTransport(settings(undefined))).toBeTypeOf("function");
  });
});
