import type { DetectionMetadata } from "../masking/mask-secrets";
import { SECRET_PATTERNS } from "../masking/secret-patterns";
import { secretRetentionMs } from "./secretRetention";

export interface Detection extends DetectionMetadata {
  typeLabel: string;
}

export interface DetectionReport {
  requestId: string;
  recoverableUntil: string;
  detections: Detection[];
}

const typeLabels = new Map<DetectionMetadata["type"], string>(
  SECRET_PATTERNS.map(({ id, description }) => [id, description]),
);
typeLabels.set("known-secret", "Secreto enmascarado antes en este chat");

/** Nombre en español de un tipo de detección, el mismo que muestra la alerta de HU10. */
export function detectionTypeLabel(type: DetectionMetadata["type"]): string | undefined {
  return typeLabels.get(type);
}

export function createDetectionReport(
  input: { requestId: string; detections: readonly DetectionMetadata[] },
  lastActivityAt: Date,
): DetectionReport {
  return {
    requestId: input.requestId,
    recoverableUntil: new Date(lastActivityAt.getTime() + secretRetentionMs).toISOString(),
    detections: input.detections.map(({ type, location: { line, column }, marker }) => {
      const typeLabel = typeLabels.get(type);
      if (typeLabel === undefined) throw new Error("Tipo de detección desconocido");
      return { type, typeLabel, location: { line, column }, marker };
    }),
  };
}
