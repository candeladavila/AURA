import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Archivo del modelo con su tamaño y su huella SHA-256, fijados en el ADR-006. */
export interface ModelFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

export interface ModelSource {
  /** Dirección base de la revisión fijada; cada archivo se descarga de `${baseUrl}/${path}`. */
  readonly baseUrl: string;
  readonly files: readonly ModelFile[];
}

/** Modelo del nivel 1 elegido en el ADR-006, en su revisión fijada. */
export const MINILM: ModelSource = {
  baseUrl: "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900",
  files: [
    { path: "onnx/model_quantized.onnx", bytes: 118308126, sha256: "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc" },
    { path: "tokenizer.json", bytes: 17082913, sha256: "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441" },
    { path: "tokenizer_config.json", bytes: 496, sha256: "3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2" },
  ],
};

export interface EnsureOptions {
  /** Carpeta local donde se guardan los archivos (almacenamiento global de la extensión). */
  readonly directory: string;
  readonly source?: ModelSource;
  readonly fetch?: typeof globalThis.fetch;
}

class ModelDownloadError extends Error {
  constructor(path: string, reason: string) {
    super(`No se pudo obtener ${path} del modelo del modo Auto: ${reason}.`);
  }
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

async function isIntact(path: string, file: ModelFile): Promise<boolean> {
  const info = await stat(path).catch(() => undefined);
  return info?.size === file.bytes && await hashFile(path) === file.sha256;
}

/** Descarga un archivo a `.part`, comprueba su tamaño y su SHA-256 y solo entonces lo deja en su sitio. */
async function download(url: string, target: string, file: ModelFile, fetch: typeof globalThis.fetch): Promise<void> {
  const partial = `${target}.part`;
  await mkdir(dirname(target), { recursive: true });
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new ModelDownloadError(file.path, `estado ${response.status}`);
    const hash = createHash("sha256");
    let bytes = 0;
    const output = await open(partial, "w");
    try {
      for await (const chunk of response.body) {
        hash.update(chunk);
        bytes += chunk.byteLength;
        if (bytes > file.bytes) throw new ModelDownloadError(file.path, "tamaño inesperado");
        await output.write(chunk);
      }
    } finally {
      await output.close();
    }
    if (bytes !== file.bytes) throw new ModelDownloadError(file.path, "tamaño inesperado");
    if (hash.digest("hex") !== file.sha256) throw new ModelDownloadError(file.path, "la huella SHA-256 no coincide");
    await rename(partial, target);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

/**
 * Devuelve la ruta local de cada archivo del modelo. Descarga de la revisión fijada los que faltan o no son íntegros
 * y comprueba su tamaño y su SHA-256 antes de guardarlos. Solo descarga archivos del modelo: nunca envía datos.
 */
export async function ensureModelFiles(options: EnsureOptions): Promise<Record<string, string>> {
  const { directory, source = MINILM, fetch = globalThis.fetch } = options;
  const paths: Record<string, string> = {};
  for (const file of source.files) {
    const target = join(directory, file.path);
    if (!await isIntact(target, file)) await download(`${source.baseUrl}/${file.path}`, target, file, fetch);
    paths[file.path] = target;
  }
  return paths;
}
