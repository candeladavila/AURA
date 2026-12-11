import { randomUUID } from "node:crypto";
import type { Detection } from "./detection-report";
import { matchSecrets, SECRET_PATTERNS, type SecretPattern } from "./secret-patterns";

/** Texto procesado localmente con el catálogo de patrones de secretos. */
export type MaskedText = string & { readonly __brand: "MaskedText" };

const requestMarker = /<SECRET_[0-9a-f-]{36}_[1-9][0-9]*>/g;
type Range = { start: number; end: number };
type DetectedRange = Range & { secretPattern?: SecretPattern | undefined };
type Markers = {
  pattern: RegExp;
  format: (number: number) => string;
  remember?: (marker: string, value: string) => void;
  recordDetection?: (detection: Detection) => void;
  known?: { ranges: Range[]; markersByValue: ReadonlyMap<string, string> };
};

const sequentialMarkers: Markers = {
  pattern: /<SECRET_[1-9][0-9]*>/g,
  format: (number) => `<SECRET_${number}>`,
};

export function maskSecrets(text: string): MaskedText {
  return maskRanges(text, sequentialMarkers);
}

export function maskRequest(text: string, knownValues: Iterable<string> = []) {
  const requestId = randomUUID();
  const mapping = new Map<string, string>();
  const detections: Detection[] = [];
  const content = maskRanges(text, {
    pattern: requestMarker,
    format: (number) => `<SECRET_${requestId}_${number}>`,
    remember: (marker, value) => mapping.set(marker, value),
    recordDetection: (detection) => detections.push(detection),
    known: { ranges: findKnownRanges(text, knownValues), markersByValue: new Map() },
  });
  return { requestId, content, mapping, detections };
}

export function unmaskRequest(text: string, mapping: ReadonlyMap<string, string>): string {
  return text.replace(requestMarker, (marker) => mapping.get(marker) ?? marker);
}

export function maskReply(text: string, mapping: ReadonlyMap<string, string>): MaskedText {
  const markersByValue = new Map<string, string>();
  for (const [marker, value] of mapping) {
    if (value.length === 0 || markersByValue.has(value)) continue;
    markersByValue.set(value, marker);
  }
  return maskRanges(text, {
    ...sequentialMarkers,
    known: { ranges: findKnownRanges(text, markersByValue.keys()), markersByValue },
  });
}

function findKnownRanges(text: string, values: Iterable<string>): Range[] {
  const ranges: Range[] = [];
  for (const value of new Set(values)) {
    if (value.length === 0) continue;
    let start = text.indexOf(value);
    while (start !== -1) {
      ranges.push({ start, end: start + value.length });
      start = text.indexOf(value, start + 1);
    }
  }
  return ranges;
}

function maskRanges(text: string, { pattern, format, remember, recordDetection, known }: Markers): MaskedText {
  const matches: DetectedRange[] = SECRET_PATTERNS.flatMap((secretPattern) =>
    matchSecrets(secretPattern, text).map(({ start, end }) => ({ start, end, secretPattern })),
  );
  if (known) {
    for (const range of known.ranges) matches.push(range);
  }
  if (matches.length === 0) return text as MaskedText;

  // La ordenación estable conserva el orden del catálogo cuando coincide el inicio.
  matches.sort((left, right) => left.start - right.start);
  const ranges: DetectedRange[] = [];
  // La unión de tramos evita dejar visible parte de una coincidencia solapada.
  for (const { start, end, secretPattern } of matches) {
    const previous = ranges.at(-1);
    if (previous && start < previous.end) {
      previous.end = Math.max(previous.end, end);
      previous.secretPattern ??= secretPattern;
    } else {
      ranges.push({ start, end, secretPattern });
    }
  }

  const existingMarkers = new Set(text.match(pattern));
  const parts: string[] = [];
  let cursor = 0;
  let nextNumber = 1;
  let line = 1;
  let lineStart = 0;
  let nextNewline = recordDetection ? text.indexOf("\n") : -1;
  for (const { start, end, secretPattern } of ranges) {
    const value = text.slice(start, end);
    let marker = known?.markersByValue.get(value);
    if (marker === undefined) {
      do {
        marker = format(nextNumber++);
      } while (existingMarkers.has(marker));
    }
    remember?.(marker, value);
    if (recordDetection) {
      while (nextNewline !== -1 && nextNewline < start) {
        line++;
        lineStart = nextNewline + 1;
        nextNewline = text.indexOf("\n", lineStart);
      }
      recordDetection({
        type: secretPattern?.id ?? "known-secret",
        typeLabel: secretPattern?.description ?? "Secreto enmascarado antes en este chat",
        location: { line, column: start - lineStart + 1 },
        marker,
      });
    }
    parts.push(text.slice(cursor, start), marker);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("") as MaskedText;
}
