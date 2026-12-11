import type { DetectionMetadata } from "../masking/mask-secrets";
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

export interface RequestHistoryFilter {
  readonly providerId?: string;
  readonly model?: string;
  readonly hasDetections?: boolean;
}

/** Almacén local de peticiones, limitado a la cuenta indicada por el llamador. */
export interface RequestHistoryStore {
  /** Inserta o reemplaza la entrada con el mismo identificador dentro de la cuenta. */
  save(accountId: string, entry: RequestHistoryEntry): Promise<void>;
  /** Combina filtros con AND y ordena por fecha descendente y, en empate, identificador ascendente. */
  list(accountId: string, filter?: RequestHistoryFilter): Promise<readonly RequestHistoryEntry[]>;
  /** Elimina de forma persistente todas las entradas de la cuenta. Repetirlo es seguro. */
  deleteAll(accountId: string): Promise<void>;
}
