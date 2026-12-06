/**
 * Reglas conservadoras de HU05-T01 (docs/hu05-estrategia-optimizacion.md). Devuelven un candidato;
 * aceptarlo o no lo decide `optimizePrompt` con el contador de la pareja.
 *
 * Solo se toca la prosa. Cualquier otra línea (código, listas, tablas, citas, títulos, texto indentado,
 * JSON o YAML anidado) se conserva tal cual, y las líneas vacías junto a ella también.
 *
 * Devuelve `undefined` si el análisis es incierto (por ejemplo, un bloque de código sin cerrar).
 */
export function applyRules(prompt: string): string | undefined {
  const lines = prompt.split("\n");
  const prose = classifyProse(lines);
  if (prose === undefined) return undefined;
  const blank = lines.map((line, index) => prose[index] === true && isBlank(line));
  const result: string[] = [];
  for (const [index, line] of lines.entries()) {
    if (!prose[index]) {
      result.push(line);
    } else if (blank[index]) {
      // Una secuencia de líneas vacías entre dos líneas de prosa se queda en una.
      if (blank[index - 1] === true && betweenProse(lines, prose, index)) continue;
      result.push(line);
    } else {
      // Los espacios finales solo se quitan si no siguen más líneas de texto: así se conserva el salto de Markdown.
      result.push(isBlank(lines[index + 1] ?? "") ? line.replace(/[ \t]+$/, "") : line);
    }
  }
  return result.join("\n");
}

function isBlank(line: string): boolean {
  return /^[ \t]*$/.test(line);
}

/** `true` si la línea es prosa (o una línea vacía fuera de un bloque de código); `undefined` si un bloque no se cierra. */
function classifyProse(lines: readonly string[]): boolean[] | undefined {
  let fence: string | undefined;
  const prose = lines.map((line) => {
    const opener = /^(```|~~~)/.exec(line)?.[1];
    if (fence !== undefined) {
      if (line.startsWith(fence)) fence = undefined;
      return false;
    }
    if (opener !== undefined) {
      fence = opener;
      return false;
    }
    return isBlank(line) || isProseLine(line);
  });
  return fence === undefined ? prose : undefined;
}

function isProseLine(line: string): boolean {
  if (/^[ \t]/.test(line)) return false; // texto indentado o anidado
  if (/^([-*+]\s|\d+[.)]\s|>|#|[{}[\]"])/.test(line)) return false; // listas, citas, títulos y JSON
  return !line.includes("`") && !line.includes("|"); // código en línea y tablas
}

/** `true` si la línea vacía `index` está entre dos líneas de prosa con texto. */
function betweenProse(lines: readonly string[], prose: readonly boolean[], index: number): boolean {
  let before = index - 1;
  while (before >= 0 && prose[before] === true && isBlank(lines[before] ?? "")) before--;
  let after = index + 1;
  while (after < lines.length && prose[after] === true && isBlank(lines[after] ?? "")) after++;
  return prose[before] === true && prose[after] === true;
}
