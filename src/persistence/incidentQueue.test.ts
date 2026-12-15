import { describe, expect, it } from "vitest";
import { readQueuedIncidents } from "./incidentQueue";

const incident = {
  credentialType: "github-token",
  detectedAt: "2026-12-15T08:30:00.000Z",
  sessionHash: "a".repeat(64),
};

describe("readQueuedIncidents", () => {
  it.each(["{", "null", "{}"])("devuelve una cola vacía para %s", (payload) => {
    expect(readQueuedIncidents(payload)).toEqual([]);
  });

  it("descarta entradas inválidas y conserva solo los campos permitidos en el orden original", () => {
    const later = { ...incident, credentialType: "jwt", detectedAt: "2026-12-15T09:00:00.000Z" };
    const payload = JSON.stringify([
      null,
      { ...incident, credentialType: "unknown" },
      { ...incident, unexpected: "synthetic-data" },
      { ...incident, detectedAt: "invalid-date" },
      { ...incident, sessionHash: "synthetic-session-token" },
      later,
    ]);

    expect(readQueuedIncidents(payload)).toEqual([incident, later]);
  });
});
