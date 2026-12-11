import { expect, test } from "vitest";
import { maskRequest } from "../masking/mask-secrets";
import { createDetectionReport } from "./detectionReport";

const lastActivityAt = new Date("2026-03-15T10:30:00+01:00");
const recoverableUntil = "2026-04-14T09:30:00.000Z";

test("HU10-T02: el informe conserva la correspondencia con los tramos de maskRequest", () => {
  const fictitiousKey = "AKIAEXAMPLE000000000";
  const knownValue = "valor-ficticio-previo";
  const { requestId, content, detections } = maskRequest(
    `inicio\r\n😀 password = "${fictitiousKey}"\n${knownValue}`,
    [`"${fictitiousKey}`, knownValue],
  );
  const firstMarker = `<SECRET_${requestId}_1>`;
  const secondMarker = `<SECRET_${requestId}_2>`;

  expect(content).toBe(`inicio\r\n😀 password = ${firstMarker}"\n${secondMarker}`);
  expect(createDetectionReport({ requestId, detections }, lastActivityAt)).toStrictEqual({
    requestId,
    recoverableUntil,
    detections: [
      {
        type: "aws-access-key-id",
        typeLabel: "ID de clave de acceso de AWS",
        location: { line: 2, column: 15 },
        marker: firstMarker,
      },
      {
        type: "known-secret",
        typeLabel: "Secreto enmascarado antes en este chat",
        location: { line: 3, column: 1 },
        marker: secondMarker,
      },
    ],
  });
});

test("HU10-T02: un marcador preexistente no se cuenta como detección", () => {
  const result = maskRequest("Texto sin secretos <SECRET_00000000-0000-4000-8000-000000000001_1>");
  expect(createDetectionReport(result, lastActivityAt)).toStrictEqual({
    requestId: result.requestId,
    recoverableUntil,
    detections: [],
  });
});

test("HU10-T02: la proyección serializada excluye campos extras incluso en location", () => {
  const result = maskRequest('password = "valor-ficticio-123"');
  const [detection] = result.detections;
  if (!detection) throw new Error("Se esperaba una detección ficticia");

  const input = {
    ...result,
    context: "contexto-ficticio",
    detections: [{
      ...detection,
      value: "valor-ficticio-123",
      prefix: "prefijo-ficticio",
      suffix: "sufijo-ficticio",
      length: 18,
      fingerprint: "huella-ficticia",
      location: { ...detection.location, end: 31, context: "contexto-ficticio-anidado" },
    }],
  };

  expect(JSON.stringify(createDetectionReport(input, lastActivityAt))).toBe(JSON.stringify({
    requestId: result.requestId,
    recoverableUntil,
    detections: [{
      type: "generic-quoted-assignment",
      typeLabel: "Secreto asignado entre comillas",
      location: { line: 1, column: 13 },
      marker: detection.marker,
    }],
  }));
});
