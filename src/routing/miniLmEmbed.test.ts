import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createMiniLmEmbed, loadMiniLm, MAX_TOKENS, type EmbeddingSession, type EmbeddingTokenizer } from "./miniLmEmbed";

/** Modelo de prueba: devuelve, para cada token, un vector [id, 1]. */
function fakeSession(inputNames = ["input_ids", "attention_mask", "token_type_ids"]) {
  const run = vi.fn<EmbeddingSession["run"]>(async (feeds) => {
    const ids = [...(feeds.input_ids?.data ?? [])].map(Number);
    return { data: Float32Array.from(ids.flatMap((id) => [id, 1])), dims: [1, ids.length, 2] };
  });
  return { inputNames, run };
}
const tokenizer = (ids: number[]): EmbeddingTokenizer => ({ encode: () => ({ ids }) });

describe("generador de embeddings con MiniLM (#122)", () => {
  it("trunca a 128 tokens como en HU12-T01", () => {
    expect(MAX_TOKENS).toBe(128);
  });

  it("devuelve la media de los vectores de los tokens", async () => {
    const session = fakeSession();
    const embed = createMiniLmEmbed({ loadSession: async () => session, loadTokenizer: async () => tokenizer([0, 10, 2]) });

    expect(await embed("Hola")).toEqual([4, 1]);
  });

  it("pasa los identificadores, la máscara y los tipos de token en int64", async () => {
    const session = fakeSession();
    await createMiniLmEmbed({ loadSession: async () => session, loadTokenizer: async () => tokenizer([0, 7, 2]) })("Hola");

    const feeds = session.run.mock.calls[0]?.[0];
    expect([...feeds?.input_ids?.data ?? []]).toEqual([0n, 7n, 2n]);
    expect([...feeds?.attention_mask?.data ?? []]).toEqual([1n, 1n, 1n]);
    expect([...feeds?.token_type_ids?.data ?? []]).toEqual([0n, 0n, 0n]);
    expect(feeds?.input_ids?.dims).toEqual([1, 3]);
  });

  it("no pasa entradas que el modelo no tiene", async () => {
    const session = fakeSession(["input_ids", "attention_mask"]);
    await createMiniLmEmbed({ loadSession: async () => session, loadTokenizer: async () => tokenizer([0, 2]) })("Hola");

    expect(Object.keys(session.run.mock.calls[0]?.[0] ?? {})).toEqual(["input_ids", "attention_mask"]);
  });

  it("al truncar conserva el token final de la secuencia", async () => {
    const session = fakeSession();
    const ids = [0, ...Array.from({ length: 200 }, (_, index) => index + 5), 2];
    await createMiniLmEmbed({ loadSession: async () => session, loadTokenizer: async () => tokenizer(ids) })("largo");

    const sent = [...session.run.mock.calls[0]?.[0].input_ids?.data ?? []].map(Number);
    expect(sent).toHaveLength(128);
    expect(sent[0]).toBe(0);
    expect(sent.at(-1)).toBe(2);
  });

  it("carga el modelo y el tokenizador una sola vez", async () => {
    const loadSession = vi.fn(async () => fakeSession());
    const loadTokenizer = vi.fn(async () => tokenizer([0, 2]));
    const embed = createMiniLmEmbed({ loadSession, loadTokenizer });

    await embed("uno");
    await embed("dos");

    expect(loadSession).toHaveBeenCalledOnce();
    expect(loadTokenizer).toHaveBeenCalledOnce();
  });

  it("si la carga falla, la reintenta en la siguiente consulta", async () => {
    const loadSession = vi.fn<() => Promise<EmbeddingSession>>()
      .mockRejectedValueOnce(new Error("sin modelo"))
      .mockResolvedValue(fakeSession());
    const embed = createMiniLmEmbed({ loadSession, loadTokenizer: async () => tokenizer([0, 2]) });

    await expect(embed("uno")).rejects.toThrow();
    await expect(embed("dos")).resolves.toEqual([1, 1]);
  });
});

// Con el modelo real descargado (AURA_MINILM_DIR apunta a su carpeta), comprueba el runtime nativo de extremo a extremo.
const modelDir = process.env.AURA_MINILM_DIR;
describe.runIf(modelDir !== undefined && existsSync(join(modelDir ?? "", "tokenizer.json")))("MiniLM real (#122)", () => {
  it("acerca dos consultas de depuración más que una de depuración y otra de explicación", async () => {
    const embed = loadMiniLm({
      "onnx/model_quantized.onnx": join(modelDir ?? "", "onnx/model_quantized.onnx"),
      "tokenizer.json": join(modelDir ?? "", "tokenizer.json"),
      "tokenizer_config.json": join(modelDir ?? "", "tokenizer_config.json"),
    });
    const cosine = (a: readonly number[], b: readonly number[]) =>
      a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0) / Math.hypot(...a) / Math.hypot(...b);
    const [bug, otherBug, explain] = await Promise.all([
      embed("La aplicación muestra un error al abrir un archivo"),
      embed("El programa falla al guardar los cambios"),
      embed("Explica qué es una promesa en JavaScript"),
    ]);

    expect(bug).toHaveLength(384);
    expect(cosine(bug, otherBug)).toBeGreaterThan(cosine(bug, explain));
  }, 30000);
});
