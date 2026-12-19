import { describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import type { Embed } from "./knnLevel";
import { createMiniLmLevel } from "./miniLmLevel";

const prompt = "Explica qué es una promesa" as MaskedText;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const references = [
  { category: "explicacion" as const, text: "ref-explicacion" },
  { category: "depuracion" as const, text: "ref-depuracion" },
];
const vectors: Record<string, number[]> = { "ref-explicacion": [1, 0], "ref-depuracion": [0, 1], [prompt]: [0.99, 0.1] };
const embed: Embed = async (text) => vectors[text] ?? [0, 0];

describe("nivel 1 con MiniLM (#122)", () => {
  it("descarga el modelo en su carpeta, lo carga y clasifica con KNN cuando está listo", async () => {
    const ensure = vi.fn(async () => ({ "tokenizer.json": "/modelos/minilm/tokenizer.json" }));
    const load = vi.fn(() => embed);
    const level = createMiniLmLevel({ directory: "/modelos/minilm", ensure, load, references });

    expect(await level(prompt)).toBeUndefined();
    await flush();

    expect(ensure).toHaveBeenCalledWith({ directory: "/modelos/minilm" });
    expect(load).toHaveBeenCalledWith({ "tokenizer.json": "/modelos/minilm/tokenizer.json" });
    expect(await level(prompt)).toBe("explicacion");
  });

  it("si la descarga falla, se abstiene sin cargar el modelo", async () => {
    const load = vi.fn(() => embed);
    const level = createMiniLmLevel({ directory: "/modelos/minilm", ensure: async () => { throw new Error("sin red"); }, load, references });

    await level(prompt);
    await flush();

    expect(await level(prompt)).toBeUndefined();
    expect(load).not.toHaveBeenCalled();
  });

  it("usa por defecto las referencias del corpus v4", async () => {
    const seen: string[] = [];
    const level = createMiniLmLevel({
      directory: "/modelos/minilm", ensure: async () => ({}),
      load: () => async (text) => { seen.push(text); return [1, 0]; },
    });

    await level(prompt);
    await flush();
    await level(prompt);

    expect(seen).toContain("La aplicación muestra un error al abrir un archivo");
  });
});

describe("preparación completa del nivel 1 antes de decidir (#126)", () => {
  /** Resuelve con `undefined` si la consulta no responde enseguida. */
  const answersAtOnce = (pending: Promise<unknown>) =>
    Promise.race([pending, new Promise((resolve) => setTimeout(() => resolve("esperando"), 20))]);

  it("se abstiene sin esperar mientras carga el modelo y calcula las referencias", async () => {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => { open = resolve; });
    const slowEmbed: Embed = async (text) => { await gate; return embed(text); };
    const level = createMiniLmLevel({ directory: "/modelos/minilm", ensure: async () => ({}), load: () => slowEmbed, references });

    await level(prompt);
    await flush();

    expect(await answersAtOnce(Promise.resolve(level(prompt)))).toBeUndefined();
    open();
    await flush();
    expect(await level(prompt)).toBe("explicacion");
  });

  it("si el modelo no carga, se abstiene y lo vuelve a preparar en la siguiente consulta", async () => {
    const load = vi.fn((): Embed => async () => { throw new Error("modelo dañado"); });
    const level = createMiniLmLevel({ directory: "/modelos/minilm", ensure: async () => ({}), load, references });

    await level(prompt);
    await flush();
    expect(await level(prompt)).toBeUndefined();

    expect(load).toHaveBeenCalledTimes(2);
  });
});
