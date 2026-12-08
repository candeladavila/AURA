import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { QUERY_CATEGORIES } from "./categories";
import { KNN_REFERENCES } from "./knnReferences";

describe("referencias del KNN (#122)", () => {
  it("son las 64 referencias del corpus v4 de HU12-T01, en su orden", async () => {
    const corpus = JSON.parse(await readFile("docs/investigacion/hu12-consultas-sinteticas-v4.json", "utf8")) as {
      referencia: [string, string][];
    };

    expect(KNN_REFERENCES.map(({ category, text }) => [category, text])).toEqual(corpus.referencia);
    expect(KNN_REFERENCES).toHaveLength(64);
  });

  it("tienen ejemplos de las cuatro categorías y de ninguna otra", () => {
    expect([...new Set(KNN_REFERENCES.map(({ category }) => category))].sort()).toEqual([...QUERY_CATEGORIES].sort());
  });
});
