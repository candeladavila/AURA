import { expect, test } from "vitest";
import { buildDetectionReport } from "./detection-report";
import { maskRequest } from "./mask-secrets";

const lastActivityAt = new Date("2026-12-02T15:30:00.000Z");
const recoverableUntil = "2027-01-01T15:30:00.000Z";

test("el informe consume las detecciones reales de HU03 en el orden del prompt", () => {
  const aws = "AKIAEXAMPLE000000000";
  const known = "valor-ficticio-previo";
  const masked = maskRequest(
    `🔒 password = "${aws}"\r\n${known}\n${aws}`,
    [`"${aws}`, known],
  );
  const first = `<SECRET_${masked.requestId}_1>`;
  const second = `<SECRET_${masked.requestId}_2>`;
  const third = `<SECRET_${masked.requestId}_3>`;
  const detections = [
    {
      type: "aws-access-key-id",
      typeLabel: "ID de clave de acceso de AWS",
      location: { line: 1, column: 15 },
      marker: first,
    },
    {
      type: "known-secret",
      typeLabel: "Secreto enmascarado antes en este chat",
      location: { line: 2, column: 1 },
      marker: second,
    },
    {
      type: "aws-access-key-id",
      typeLabel: "ID de clave de acceso de AWS",
      location: { line: 3, column: 1 },
      marker: third,
    },
  ];

  expect(masked.content).toBe(`🔒 password = ${first}"\r\n${second}\n${third}`);
  expect(masked.detections).toStrictEqual(detections);
  expect(buildDetectionReport(masked, lastActivityAt)).toStrictEqual({
    requestId: masked.requestId,
    recoverableUntil,
    detections,
  });
});

test("una petición sin secretos conserva el informe con detecciones vacías", () => {
  const masked = maskRequest("Revisa este texto.");
  expect(masked.detections).toStrictEqual([]);

  expect(buildDetectionReport(masked, lastActivityAt)).toStrictEqual({
    requestId: masked.requestId,
    recoverableUntil,
    detections: [],
  });
});
