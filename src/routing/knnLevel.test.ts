import { describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { createKnnLevel, MIN_MARGIN, MIN_SIMILARITY, type Embed, type KnnReference } from "./knnLevel";

const masked = (text: string) => text as MaskedText;

const references: KnnReference[] = [
  { text: "ref-depuracion", category: "depuracion" },
  { text: "ref-depuracion-2", category: "depuracion" },
  { text: "ref-explicacion", category: "explicacion" },
];

/** Vectores unitarios inventados: la similitud coseno entre ellos se calcula a mano en cada caso. */
const vectors: Record<string, number[]> = {
  "ref-depuracion": [1, 0, 0],
  "ref-depuracion-2": [0.9, 0.4359, 0],
  "ref-explicacion": [0, 1, 0],
  // Similitud 0,99 con depuración (segunda referencia) y 0,28 con explicación: margen 0,71.
  "claro": [0.96, 0.28, 0],
  // Similitud 0,6 con depuración: por debajo del umbral de similitud.
  "lejano": [0.6, 0, 0.8],
  // Similitud 0,89 con depuración y 0,8 con explicación: margen 0,09, por debajo del umbral.
  "dudoso": [0.6, 0.8, 0],
};
const embed: Embed = async (text) => {
  const vector = vectors[text];
  if (!vector) throw new Error("texto sin vector de prueba");
  return vector;
};

describe("nivel 1: embeddings y KNN (HU12-T02)", () => {
  it("usa los umbrales del diseño de HU12-T01", () => {
    expect(MIN_SIMILARITY).toBe(0.6765026169656927);
    expect(MIN_MARGIN).toBe(0.24152580220061282);
  });

  it("elige la categoría del vecino más cercano si supera la similitud y el margen", async () => {
    const level = createKnnLevel({ embed, references });

    expect(await level(masked("claro"))).toBe("depuracion");
  });

  it("se abstiene si la similitud no llega al umbral", async () => {
    expect(await createKnnLevel({ embed, references })(masked("lejano"))).toBeUndefined();
  });

  it("se abstiene si el margen frente a otra categoría no llega al umbral", async () => {
    expect(await createKnnLevel({ embed, references })(masked("dudoso"))).toBeUndefined();
  });

  it("mide el margen frente a otra categoría, no frente a otro ejemplo de la misma", async () => {
    // El segundo vecino es de depuración y está muy cerca; el margen se mide contra explicación.
    const level = createKnnLevel({ embed, references, minSimilarity: 0.5, minMargin: 0.5 });

    expect(await level(masked("claro"))).toBe("depuracion");
  });

  it("se abstiene si falla el generador de embeddings", async () => {
    expect(await createKnnLevel({ embed, references })(masked("sin vector"))).toBeUndefined();
  });

  it("calcula los vectores de las referencias una sola vez", async () => {
    const spy = vi.fn(embed);
    const level = createKnnLevel({ embed: spy, references });

    await level(masked("claro"));
    await level(masked("dudoso"));

    expect(spy).toHaveBeenCalledTimes(references.length + 2);
  });

  it("no deja que el identificador de un marcador de secreto cambie el vector", async () => {
    const spy = vi.fn(async () => [1, 0, 0]);
    const level = createKnnLevel({ embed: spy, references });

    await level(masked("Revisa <SECRET_req-7_3>"));

    expect(spy).toHaveBeenLastCalledWith("Revisa <SECRET>");
  });
});
