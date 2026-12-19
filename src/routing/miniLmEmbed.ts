import { readFile } from "node:fs/promises";
import type { Embed } from "./knnLevel";

/** Lo que el generador necesita del modelo: los nombres de sus entradas y una ejecución. */
export interface EmbeddingSession {
  readonly inputNames: readonly string[];
  run(feeds: Record<string, { data: BigInt64Array; dims: readonly number[] }>): Promise<{ data: Float32Array; dims: readonly number[] }>;
}

export interface EmbeddingTokenizer {
  encode(text: string): { ids: readonly number[] };
}

export interface MiniLmOptions {
  readonly loadSession: () => Promise<EmbeddingSession>;
  readonly loadTokenizer: () => Promise<EmbeddingTokenizer>;
}

/** Máximo de tokens por consulta, como en la evaluación de HU12-T01. */
export const MAX_TOKENS = 128;

/** Trunca como el tokenizador de HU12-T01: conserva el primer y el último token especial. */
function truncate(ids: readonly number[]): readonly number[] {
  if (ids.length <= MAX_TOKENS) return ids;
  return [...ids.slice(0, MAX_TOKENS - 1), ids[ids.length - 1] ?? 0];
}

/**
 * Generador de embeddings del nivel 1 con MiniLM (ADR-006): media de los vectores de los tokens, como en la
 * evaluación de HU12-T01. Carga el modelo y el tokenizador la primera vez y, si fallan, lo reintenta en la siguiente.
 */
export function createMiniLmEmbed(options: MiniLmOptions): Embed {
  let loaded: Promise<[EmbeddingSession, EmbeddingTokenizer]> | undefined;
  return async (text) => {
    loaded ??= Promise.all([options.loadSession(), options.loadTokenizer()]);
    const [session, tokenizer] = await loaded.catch((error: unknown) => { loaded = undefined; throw error; });
    const ids = truncate(tokenizer.encode(text).ids);
    const tensor = (values: (id: number) => bigint) => ({ data: BigInt64Array.from(ids, values), dims: [1, ids.length] });
    const all = { input_ids: tensor(BigInt), attention_mask: tensor(() => 1n), token_type_ids: tensor(() => 0n) };
    const feeds = Object.fromEntries(Object.entries(all).filter(([name]) => session.inputNames.includes(name)));
    const output = await session.run(feeds);
    const [, tokens = 0, size = 0] = output.dims;
    const vector = new Array<number>(size).fill(0);
    for (let token = 0; token < tokens; token++) {
      for (let index = 0; index < size; index++) vector[index] = (vector[index] ?? 0) + (output.data[token * size + index] ?? 0) / tokens;
    }
    return vector;
  };
}

/**
 * Generador con el runtime nativo de ONNX y los archivos descargados por `ensureModelFiles`. Un hilo de cálculo y
 * sin arena de memoria, como en la medición de HU12-T01 en VS Code.
 */
export function loadMiniLm(paths: Readonly<Record<string, string>>): Embed {
  const path = (name: string) => {
    const value = paths[name];
    if (value === undefined) throw new Error(`Falta ${name} del modelo del modo Auto.`);
    return value;
  };
  return createMiniLmEmbed({
    loadSession: async () => {
      const ort = await import("onnxruntime-node");
      const session = await ort.InferenceSession.create(path("onnx/model_quantized.onnx"), {
        executionProviders: ["cpu"], intraOpNumThreads: 1, enableCpuMemArena: false,
      });
      return {
        inputNames: session.inputNames,
        run: async (feeds) => {
          const tensors = Object.fromEntries(Object.entries(feeds).map(([name, { data, dims }]) => [name, new ort.Tensor("int64", data, [...dims])]));
          const output = (await session.run(tensors))[session.outputNames[0] ?? ""];
          if (!output) throw new Error("El modelo del modo Auto no devolvió vectores.");
          return { data: output.data as Float32Array, dims: output.dims };
        },
      };
    },
    loadTokenizer: async () => {
      const { Tokenizer } = await import("@huggingface/tokenizers");
      const [json, config] = await Promise.all([readFile(path("tokenizer.json"), "utf8"), readFile(path("tokenizer_config.json"), "utf8")]);
      const tokenizer = new Tokenizer(JSON.parse(json) as object, JSON.parse(config) as object);
      return { encode: (text: string) => ({ ids: tokenizer.encode(text).ids }) };
    },
  });
}
