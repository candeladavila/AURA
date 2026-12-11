import type { SecretPatternId } from "./secret-patterns";

export interface Detection {
  type: SecretPatternId | "known-secret";
  typeLabel: string;
  location: { line: number; column: number };
  marker: string;
}

export interface DetectionReport {
  requestId: string;
  recoverableUntil: string;
  detections: Detection[];
}

type ReportSource = Pick<DetectionReport, "requestId" | "detections">;

const retentionMs = 30 * 24 * 60 * 60 * 1000;

export function buildDetectionReport(
  { requestId, detections }: ReportSource,
  lastActivityAt: Date,
): DetectionReport {
  return {
    requestId,
    recoverableUntil: new Date(lastActivityAt.getTime() + retentionMs).toISOString(),
    detections,
  };
}
