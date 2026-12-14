import type { DetectionMetadata } from "../masking/mask-secrets";
import { SECRET_PATTERNS } from "../masking/secret-patterns";
import type { SentPair } from "./chatStore";

/** Recuentos comunicados por el proveedor. Un dato ausente se representa con null. */
export interface RequestTokenUsage {
  readonly input: number | null;
  readonly output: number | null;
  readonly total: number | null;
}

export interface RequestDetectionCount {
  readonly type: DetectionMetadata["type"];
  readonly count: number;
}

/** Proyección de RF-15 para la vista. Contiene metadatos estructurados de un envío. */
export interface RequestHistoryEntry {
  readonly id: string;
  readonly chatId: string;
  readonly sentAt: number;
  readonly pair: Readonly<SentPair>;
  readonly tokens: RequestTokenUsage;
  readonly detections: readonly RequestDetectionCount[];
}

const detectionTypes = new Set<string>([
  ...SECRET_PATTERNS.map(({ id }) => id),
  "known-secret",
]);

export function isRequestDetectionType(type: string): type is DetectionMetadata["type"] {
  return detectionTypes.has(type);
}

export function isValidDetectionCount(count: unknown): count is number {
  return typeof count === "number" && Number.isSafeInteger(count) && count > 0;
}

/** Proyecta los metadatos del envío antes de guardarlos o exponerlos a la vista. */
export function createRequestHistoryEntry(
  metadata: Omit<RequestHistoryEntry, "detections">,
  detections: readonly Pick<DetectionMetadata, "type">[],
): RequestHistoryEntry {
  const { id, chatId, sentAt, pair, tokens } = metadata;
  const counts = new Map<DetectionMetadata["type"], number>();
  for (const { type } of detections) {
    if (isRequestDetectionType(type)) counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return {
    id,
    chatId,
    sentAt,
    pair: { providerId: pair.providerId, model: pair.model, ...(pair.level === undefined ? {} : { level: pair.level }) },
    tokens: { input: tokens.input, output: tokens.output, total: tokens.total },
    detections: Array.from(counts, ([type, count]) => ({ type, count })),
  };
}

export interface RequestHistoryFilter {
  readonly providerId?: string;
  readonly model?: string;
  readonly hasDetections?: boolean;
}

/** Almacén local de peticiones de la extensión, disponible también sin sesión. */
export interface RequestHistoryStore {
  /** Inserta o reemplaza la entrada con el mismo identificador. */
  save(entry: RequestHistoryEntry): Promise<void>;
  /** Combina filtros con AND y ordena por fecha descendente y, en empate, identificador ascendente. */
  list(filter?: RequestHistoryFilter): Promise<readonly RequestHistoryEntry[]>;
  /** Elimina de forma persistente todas las entradas del almacén local. Repetirlo es seguro. */
  deleteAll(): Promise<void>;
}
