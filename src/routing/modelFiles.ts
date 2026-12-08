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

export const MINILM: ModelSource = { baseUrl: "", files: [] };

export interface EnsureOptions {
  /** Carpeta local donde se guardan los archivos (almacenamiento global de la extensión). */
  readonly directory: string;
  readonly source?: ModelSource;
  readonly fetch?: typeof globalThis.fetch;
}

/** Devuelve la ruta local de cada archivo del modelo, descargándolo si falta o no es íntegro. */
export async function ensureModelFiles(_options: EnsureOptions): Promise<Record<string, string>> {
  return {};
}
