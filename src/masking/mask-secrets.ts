import { randomUUID } from "node:crypto";
import { matchSecrets, SECRET_PATTERNS } from "./secret-patterns";

/** Texto procesado localmente con el catálogo de patrones de secretos. */
export type MaskedText = string & { readonly __brand: "MaskedText" };

const requestMarker = /<SECRET_[0-9a-f-]{36}_[1-9][0-9]*>/g;

export function maskSecrets(text: string): MaskedText {
  return maskRanges(text, (number) => `<SECRET_${number}>`, /<SECRET_[1-9][0-9]*>/g);
}

export function maskRequest(text: string) {
  const requestId = randomUUID();
  const mapping = new Map<string, string>();
  const content = maskRanges(
    text,
    (number) => `<SECRET_${requestId}_${number}>`,
    requestMarker,
    (marker, value) => mapping.set(marker, value),
  );
  return { requestId, content, mapping };
}

export function unmaskRequest(text: string, mapping: ReadonlyMap<string, string>): string {
  return text.replace(requestMarker, (marker) => mapping.get(marker) ?? marker);
}

function maskRanges(
  text: string,
  createMarker: (number: number) => string,
  markerPattern: RegExp,
  remember?: (marker: string, value: string) => void,
): MaskedText {
  const matches = SECRET_PATTERNS.flatMap((pattern) => matchSecrets(pattern, text));
  if (matches.length === 0) return text as MaskedText;

  matches.sort((left, right) => left.start - right.start);
  const ranges: { start: number; end: number }[] = [];
  // La unión de tramos evita dejar visible parte de una coincidencia solapada.
  for (const { start, end } of matches) {
    const previous = ranges.at(-1);
    if (previous && start < previous.end) {
      previous.end = Math.max(previous.end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  const existingMarkers = new Set(text.match(markerPattern));
  const parts: string[] = [];
  let cursor = 0;
  let nextNumber = 1;
  for (const { start, end } of ranges) {
    let marker: string;
    do {
      marker = createMarker(nextNumber++);
    } while (existingMarkers.has(marker));
    remember?.(marker, text.slice(start, end));
    parts.push(text.slice(cursor, start), marker);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("") as MaskedText;
}
