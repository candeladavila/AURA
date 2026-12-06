/**
 * Reglas conservadoras de HU05-T01 (docs/hu05-estrategia-optimizacion.md). Devuelven un candidato;
 * aceptarlo o no lo decide `optimizePrompt` con el contador de la pareja.
 */
export function applyRules(prompt: string): string {
  const original = prompt.split("\n");
  const blank = original.map((line) => /^[ \t]*$/.test(line));
  // Los espacios finales solo se quitan si no van seguidos de otra línea de texto: así se conserva el salto de Markdown.
  const lines = original.map((line, index) => (blank[index + 1] ?? true) ? line.replace(/[ \t]+$/, "") : line);
  const kept: string[] = [];
  for (const [index, line] of lines.entries()) {
    const isBlank = line === "";
    const previousBlank = index > 0 && lines[index - 1] === "";
    if (isBlank && previousBlank) continue;
    kept.push(line);
  }
  return kept.join("\n");
}
