import type { DetectionMetadata } from "../masking/mask-secrets";

export interface Detection extends DetectionMetadata {
  typeLabel: string;
}

export interface DetectionReport {
  requestId: string;
  recoverableUntil: string;
  detections: Detection[];
}

export function createDetectionReport(
  { requestId }: { requestId: string; detections: readonly DetectionMetadata[] },
  lastActivityAt: Date,
): DetectionReport {
  return { requestId, recoverableUntil: lastActivityAt.toISOString(), detections: [] };
}
