import { expect, test } from "vitest";
import { maskRequest } from "./mask-secrets";

test("HU10-T02: anota cada tramo real en el orden y las coordenadas del prompt", () => {
  const fictitiousKey = "AKIAEXAMPLE000000000";
  const knownValue = "valor-ficticio-previo";
  const overlappingValue = `ficticio-9zQ7_#-${fictitiousKey}`;
  const result = maskRequest(
    `inicio\r\n😀 password = "${overlappingValue}"\n${knownValue} ${knownValue}`,
    [overlappingValue, knownValue],
  );
  const markers = [...result.mapping.keys()];

  expect(result.detections).toEqual([
    {
      type: "generic-quoted-assignment",
      location: { line: 2, column: 16 },
      marker: markers[0],
    },
    { type: "known-secret", location: { line: 3, column: 1 }, marker: markers[1] },
    { type: "known-secret", location: { line: 3, column: 23 }, marker: markers[2] },
  ]);
  expect(result.content).toBe(`inicio\r\n😀 password = "${markers[0]}"\n${markers[1]} ${markers[2]}`);
});

test("HU10-T02: un empate de inicio respeta el orden del catálogo", () => {
  const result = maskRequest('password = "AKIAEXAMPLE000000000"');
  expect(result.detections?.map(({ type }) => type)).toEqual(["aws-access-key-id"]);
});

test("HU10-T02: devuelve metadatos vacíos sin coincidencias", () => {
  expect(maskRequest("Texto sin coincidencias").detections).toEqual([]);
});
