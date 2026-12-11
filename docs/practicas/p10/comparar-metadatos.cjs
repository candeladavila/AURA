// Llama a los generadores compilados de A y B con la misma entrada ficticia,
// que añade `value` a una detección y `context` a su ubicación, e imprime
// qué campos conserva cada informe.
//
// Uso, tras `npm run compile` en cada copia:
//   node comparar-metadatos.cjs <copia-A> <copia-B> > comparacion-metadatos.txt
const path = require("node:path");

const [copyA, copyB] = process.argv.slice(2);
if (!copyA || !copyB) {
  console.error("Uso: node comparar-metadatos.cjs <copia-A> <copia-B>");
  process.exit(1);
}

const { buildDetectionReport } = require(path.resolve(copyA, "out/masking/detection-report.js"));
const { createDetectionReport } = require(path.resolve(copyB, "out/chat/detectionReport.js"));

const lastActivityAt = new Date("2026-12-02T15:30:00.000Z");
const input = {
  requestId: "00000000-0000-4000-8000-000000000000",
  detections: [
    {
      type: "aws-access-key-id",
      typeLabel: "ID de clave de acceso de AWS",
      location: { line: 1, column: 1, context: "contexto-ficticio" },
      marker: "<SECRET_00000000-0000-4000-8000-000000000000_1>",
      value: "AKIAEXAMPLE000000000",
    },
  ],
};

const summarize = (experiment, report) => {
  const [detection] = report.detections;
  const detectionFields = Object.keys(detection).sort();
  const locationFields = Object.keys(detection.location).sort();
  return JSON.stringify({
    experiment,
    retainsExtraData: detectionFields.includes("value") || locationFields.includes("context"),
    detectionFields,
    locationFields,
    recoverableUntil: report.recoverableUntil,
  });
};

console.log(summarize("A", buildDetectionReport(structuredClone(input), lastActivityAt)));
console.log(summarize("B", createDetectionReport(structuredClone(input), lastActivityAt)));
