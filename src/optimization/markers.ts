/** Cualquier marcador de enmascarado: `<SECRET_n>`, `<SECRET_<requestId>_n>` o uno literal que ya venía en el texto. */
const MARKER = /<SECRET_[^<>\s]*>/g;

/** `true` si `candidate` conserva exactamente los marcadores de `original`: mismo contenido, número y orden. */
export function sameMarkers(original: string, candidate: string): boolean {
  const before = original.match(MARKER) ?? [];
  const after = candidate.match(MARKER) ?? [];
  return before.length === after.length && before.every((marker, index) => marker === after[index]);
}
