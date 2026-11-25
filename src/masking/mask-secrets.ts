import { randomUUID } from "node:crypto";
import { matchSecrets, SECRET_PATTERNS } from "./secret-patterns";

/** Texto procesado localmente con el catálogo de patrones de secretos. */
export type MaskedText = string & { readonly __brand: "MaskedText" };

const requestMarker = /<SECRET_[0-9a-f-]{36}_[1-9][0-9]*>/g;
type Range = { start: number; end: number };
type Markers = {
  pattern: RegExp;
  format: (number: number) => string;
  remember?: (marker: string, value: string) => void;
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
  const knownRanges: Range[] = [];
  for (const value of new Set(knownValues)) {
    if (value.length === 0) continue;
    let start = text.indexOf(value);
    while (start !== -1) {
      knownRanges.push({ start, end: start + value.length });
      start = text.indexOf(value, start + 1);
    }
  }
  const requestId = randomUUID();
  const mapping = new Map<string, string>();
  const content = maskRanges(text, {
    pattern: requestMarker,
    format: (number) => `<SECRET_${requestId}_${number}>`,
    remember: (marker, value) => mapping.set(marker, value),
    known: { ranges: knownRanges, markersByValue: new Map() },
  });
  return { requestId, content, mapping };
}

export function unmaskRequest(text: string, mapping: ReadonlyMap<string, string>): string {
  return text.replace(requestMarker, (marker) => mapping.get(marker) ?? marker);
}

export function maskReply(text: string, mapping: ReadonlyMap<string, string>): MaskedText {
  const markersByValue = new Map<string, string>();
  const knownRanges: Range[] = [];
  for (const [marker, value] of mapping) {
    if (value.length === 0 || markersByValue.has(value)) continue;
    markersByValue.set(value, marker);
    let start = text.indexOf(value);
    while (start !== -1) {
      knownRanges.push({ start, end: start + value.length });
      start = text.indexOf(value, start + 1);
    }
  }
  return maskRanges(text, {
    ...sequentialMarkers,
    known: { ranges: knownRanges, markersByValue },
  });
}

function maskRanges(text: string, { pattern, format, remember, known }: Markers): MaskedText {
  const matches: Range[] = SECRET_PATTERNS.flatMap((pattern) => matchSecrets(pattern, text));
  if (known) {
    for (const range of known.ranges) matches.push(range);
  }
  if (matches.length === 0) return text as MaskedText;

  matches.sort((left, right) => left.start - right.start);
  const ranges: Range[] = [];
  // La unión de tramos evita dejar visible parte de una coincidencia solapada.
  for (const { start, end } of matches) {
    const previous = ranges.at(-1);
    if (previous && start < previous.end) {
      previous.end = Math.max(previous.end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  const existingMarkers = new Set(text.match(pattern));
  const parts: string[] = [];
  let cursor = 0;
  let nextNumber = 1;
  for (const { start, end } of ranges) {
    const value = text.slice(start, end);
    let marker = known?.markersByValue.get(value);
    if (marker === undefined) {
      do {
        marker = format(nextNumber++);
      } while (existingMarkers.has(marker));
    }
    remember?.(marker, value);
    parts.push(text.slice(cursor, start), marker);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("") as MaskedText;
}
