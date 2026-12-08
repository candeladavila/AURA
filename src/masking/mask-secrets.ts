import { randomUUID } from "node:crypto";
import { matchSecrets, SECRET_PATTERNS, type SecretPatternId } from "./secret-patterns";

/** Texto procesado localmente con el catálogo de patrones de secretos. */
export type MaskedText = string & { readonly __brand: "MaskedText" };

const requestMarker = /<SECRET_[0-9a-f-]{36}_[1-9][0-9]*>/g;
const API_KEY_MARKER = "<SECRET_API_KEY>";
type Range = { start: number; end: number; type?: SecretPatternId; irreversible?: boolean };

export interface DetectionMetadata {
  type: SecretPatternId | "known-secret";
  location: { line: number; column: number };
  marker: string;
}

type Markers = {
  pattern: RegExp;
  format: (number: number) => string;
  remember?: (marker: string, value: string) => void;
  annotate?: (start: number, type: DetectionMetadata["type"], marker: string) => void;
  known?: { ranges: Range[]; markersByValue: ReadonlyMap<string, string> };
  irreversible?: Range[];
};

const sequentialMarkers: Markers = {
  pattern: /<SECRET_[1-9][0-9]*>/g,
  format: (number) => `<SECRET_${number}>`,
};

export function maskSecrets(text: string): MaskedText {
  return maskRanges(text, sequentialMarkers);
}

export function hideApiKey(text: string, key: string): string {
  return key ? text.replaceAll(key, API_KEY_MARKER) : text;
}

export function hideApiKeys(text: MaskedText, keys: Iterable<string>): MaskedText;
export function hideApiKeys(text: string, keys: Iterable<string>): string;
export function hideApiKeys(text: string, keys: Iterable<string>): string {
  return maskRanges(text, { ...sequentialMarkers, irreversible: findApiKeyRanges(text, keys) }, false);
}

export function maskRequest(text: string, knownValues: Iterable<string> = [], apiKeys: Iterable<string> = []) {
  const requestId = randomUUID();
  const mapping = new Map<string, string>();
  const detections: DetectionMetadata[] = [];
  let scanned = 0;
  let line = 1;
  let lineStart = 0;
  const content = maskRanges(text, {
    pattern: requestMarker,
    format: (number) => `<SECRET_${requestId}_${number}>`,
    remember: (marker, value) => mapping.set(marker, value),
    annotate: (start, type, marker) => {
      while (scanned < start) {
        if (text[scanned++] === "\n") {
          line++;
          lineStart = scanned;
        }
      }
      detections.push({ type, location: { line, column: start - lineStart + 1 }, marker });
    },
    known: { ranges: findKnownRanges(text, knownValues), markersByValue: new Map() },
    irreversible: findApiKeyRanges(text, apiKeys),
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

function findApiKeyRanges(text: string, keys: Iterable<string>): Range[] {
  return findKnownRanges(text, keys).map((range) => ({ ...range, irreversible: true }));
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

function maskRanges(
  text: string,
  { pattern, format, remember, annotate, known, irreversible }: Markers,
  detectPatterns = true,
): MaskedText {
  const matches: Range[] = detectPatterns ? SECRET_PATTERNS.flatMap((pattern) =>
    matchSecrets(pattern, text).map(({ start, end, patternId }) => ({ start, end, type: patternId })),
  ) : [];
  for (const range of known?.ranges ?? []) matches.push(range);
  for (const range of irreversible ?? []) matches.push(range);
  if (matches.length === 0) return text as MaskedText;

  // La ordenación estable conserva la precedencia del catálogo en los empates.
  matches.sort((left, right) => left.start - right.start);
  const ranges: Range[] = [];
  // La unión de tramos evita dejar visible parte de una coincidencia solapada.
  for (const match of matches) {
    const { start, end, type } = match;
    const previous = ranges.at(-1);
    if (previous && start < previous.end) {
      previous.end = Math.max(previous.end, end);
      if (previous.type === undefined && type !== undefined) previous.type = type;
      if (match.irreversible) previous.irreversible = true;
    } else {
      ranges.push({ ...match });
    }
  }

  const existingMarkers = new Set(text.match(pattern));
  const parts: string[] = [];
  let cursor = 0;
  let nextNumber = 1;
  for (const { start, end, type, irreversible } of ranges) {
    // La clave guardada y cualquier coincidencia solapada quedan fuera del mapeo y del informe de recuperación.
    if (irreversible) {
      parts.push(text.slice(cursor, start), API_KEY_MARKER);
      cursor = end;
      continue;
    }
    const value = text.slice(start, end);
    let marker = known?.markersByValue.get(value);
    if (marker === undefined) {
      do {
        marker = format(nextNumber++);
      } while (existingMarkers.has(marker));
    }
    remember?.(marker, value);
    annotate?.(start, type ?? "known-secret", marker);
    parts.push(text.slice(cursor, start), marker);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("") as MaskedText;
}
