import type { DetectionMetadata } from "../masking/mask-secrets";
import { isRequestDetectionType } from "./requestHistory";

export interface SecretIncident {
  readonly credentialType: DetectionMetadata["type"];
  readonly detectedAt: string;
}

export interface QueuedIncident extends SecretIncident {
  readonly sessionHash: string;
}

export interface IncidentQueue {
  list(): readonly QueuedIncident[];
  replace(entries: readonly QueuedIncident[]): Promise<void>;
}

export function readQueuedIncidents(payload: string): QueuedIncident[] {
  let entries: unknown;
  try {
    entries = JSON.parse(payload);
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];

  const valid: QueuedIncident[] = [];
  for (const entry of entries as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { credentialType, detectedAt, sessionHash } = entry as Record<string, unknown>;
    if (typeof credentialType === "string" && isRequestDetectionType(credentialType)
      && typeof detectedAt === "string" && Number.isFinite(Date.parse(detectedAt))
      && typeof sessionHash === "string" && /^[a-f0-9]{64}$/.test(sessionHash)) {
      valid.push({ credentialType, detectedAt, sessionHash });
    }
  }
  return valid;
}
