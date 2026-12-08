import { describe, expect, it } from "vitest";
import { sameMarkers } from "./markers";

const original = "Usa <SECRET_req-1_1> y <SECRET_req-1_2>.\n\nRepite <SECRET_req-1_1> y <SECRET_3>.";

describe("sameMarkers (HU05-T03)", () => {
  it("acepta un candidato con los mismos marcadores en el mismo orden", () => {
    expect(sameMarkers(original, "Usa <SECRET_req-1_1> y <SECRET_req-1_2>.\nRepite <SECRET_req-1_1> y <SECRET_3>.")).toBe(true);
  });

  it.each([
    ["cambia el contenido de un marcador", "Usa <SECRET_req-1_9> y <SECRET_req-1_2>.\nRepite <SECRET_req-1_1> y <SECRET_3>."],
    ["pierde una repetición", "Usa <SECRET_req-1_1> y <SECRET_req-1_2>.\nRepite y <SECRET_3>."],
    ["añade un marcador", "Usa <SECRET_req-1_1> y <SECRET_req-1_2>.\nRepite <SECRET_req-1_1> y <SECRET_3> <SECRET_3>."],
    ["cambia el orden", "Usa <SECRET_req-1_2> y <SECRET_req-1_1>.\nRepite <SECRET_req-1_1> y <SECRET_3>."],
    ["rompe un marcador", "Usa <SECRET_req-1_1> y <SECRET_req-1_2 >.\nRepite <SECRET_req-1_1> y <SECRET_3>."],
  ])("rechaza un candidato que %s", (_case, candidate) => {
    expect(sameMarkers(original, candidate)).toBe(false);
  });
});
