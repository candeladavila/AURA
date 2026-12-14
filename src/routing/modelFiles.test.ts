import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureModelFiles, MINILM, type ModelSource } from "./modelFiles";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const contents: Record<string, string> = { "onnx/modelo.onnx": "pesos inventados", "tokenizer.json": "{\"vocabulario\":1}" };
const source: ModelSource = {
  baseUrl: "https://modelos.invalid/repo/resolve/abc123",
  files: Object.entries(contents).map(([path, text]) => ({ path, bytes: Buffer.byteLength(text), sha256: sha256(text) })),
};

let directory: string;

beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "aura-modelo-")); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

function serving(overrides: Record<string, { status?: number; text?: string }> = {}) {
  return vi.fn<typeof globalThis.fetch>(async (input) => {
    const path = String(input).replace(`${source.baseUrl}/`, "");
    const override = overrides[path] ?? {};
    return new Response(override.text ?? contents[path] ?? "", { status: override.status ?? 200 });
  });
}

async function listFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1)).sort();
}

describe("archivos del modelo del nivel 1 (#122)", () => {
  it("fija los archivos de MiniLM de la revisión del ADR-006 con su tamaño y su SHA-256", () => {
    expect(MINILM.baseUrl).toBe("https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900");
    expect(MINILM.files).toEqual([
      { path: "onnx/model_quantized.onnx", bytes: 118308126, sha256: "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc" },
      { path: "tokenizer.json", bytes: 17082913, sha256: "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441" },
      { path: "tokenizer_config.json", bytes: 496, sha256: "3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2" },
    ]);
  });

  it("descarga cada archivo de la revisión fijada y devuelve su ruta local", async () => {
    const fetch = serving();

    const paths = await ensureModelFiles({ directory, source, fetch });

    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      "https://modelos.invalid/repo/resolve/abc123/onnx/modelo.onnx",
      "https://modelos.invalid/repo/resolve/abc123/tokenizer.json",
    ]);
    expect(paths).toEqual({ "onnx/modelo.onnx": join(directory, "onnx/modelo.onnx"), "tokenizer.json": join(directory, "tokenizer.json") });
    expect(await readFile(join(directory, "onnx/modelo.onnx"), "utf8")).toBe("pesos inventados");
  });

  it("no vuelve a descargar los archivos que ya están y son íntegros", async () => {
    await ensureModelFiles({ directory, source, fetch: serving() });
    const fetch = serving();

    await ensureModelFiles({ directory, source, fetch });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("vuelve a descargar un archivo guardado que no es íntegro", async () => {
    await mkdir(dirname(join(directory, "onnx/modelo.onnx")), { recursive: true });
    await writeFile(join(directory, "onnx/modelo.onnx"), "pesos alterados");
    await writeFile(join(directory, "tokenizer.json"), contents["tokenizer.json"] ?? "");
    const fetch = serving();

    await ensureModelFiles({ directory, source, fetch });

    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual(["https://modelos.invalid/repo/resolve/abc123/onnx/modelo.onnx"]);
    expect(await readFile(join(directory, "onnx/modelo.onnx"), "utf8")).toBe("pesos inventados");
  });

  it.each([
    ["el SHA-256 no coincide", { "tokenizer.json": { text: "{\"vocabulario\":2}" } }],
    ["el tamaño no coincide", { "tokenizer.json": { text: "{}" } }],
    ["el servidor responde con un error", { "tokenizer.json": { status: 404 } }],
  ])("falla y no deja el archivo si %s", async (_case, overrides) => {
    await expect(ensureModelFiles({ directory, source, fetch: serving(overrides) })).rejects.toThrow();

    expect(await listFiles(directory)).toEqual([join("onnx", "modelo.onnx")]);
  });
});
