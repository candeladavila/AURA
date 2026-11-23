import { matchSecrets, SECRET_PATTERNS } from "./secret-patterns";

/** Texto procesado localmente con el catálogo de patrones de secretos. */
export type MaskedText = string & { readonly __brand: "MaskedText" };

export function maskSecrets(text: string): MaskedText {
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

  const existingMarkers = new Set(text.match(/<SECRET_[1-9][0-9]*>/g));
  const parts: string[] = [];
  let cursor = 0;
  let nextNumber = 1;
  for (const { start, end } of ranges) {
    let marker: string;
    do {
      marker = `<SECRET_${nextNumber++}>`;
    } while (existingMarkers.has(marker));
    parts.push(text.slice(cursor, start), marker);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("") as MaskedText;
}
