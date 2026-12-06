/**
 * Reglas conservadoras de HU05-T01 (docs/hu05-estrategia-optimizacion.md). Devuelven un candidato;
 * aceptarlo o no lo decide `optimizePrompt` con el contador de la pareja.
 */
export function applyRules(prompt: string): string {
  const lines = prompt.split("\n").map((line) => line.replace(/[ \t]+$/, ""));
  const kept: string[] = [];
  for (const [index, line] of lines.entries()) {
    const isBlank = line === "";
    const previousBlank = index > 0 && lines[index - 1] === "";
    if (isBlank && previousBlank) continue;
    kept.push(line);
  }
  return kept.join("\n");
}
