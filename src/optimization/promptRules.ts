/**
 * Reglas conservadoras de HU05-T01 (docs/hu05-estrategia-optimizacion.md). Devuelven un candidato;
 * aceptarlo o no lo decide `optimizePrompt` con el contador de la pareja.
 *
 * Solo se toca la prosa. Cualquier otra línea (código, listas, tablas, citas, títulos, texto indentado,
 * JSON o YAML anidado) se conserva tal cual, y las líneas vacías junto a ella también.
 *
 * Un JSON que ocupa varias líneas se protege entero, aunque alguna de sus líneas parezca prosa.
 *
 * Devuelve `undefined` si el análisis es incierto: un bloque de código o un JSON sin cerrar, o un bloque HTML.
 */
export function applyRules(prompt: string): string | undefined {
  // Las líneas se analizan sin su terminador (`\n` o `\r\n`), que se conserva al reconstruir el prompt.
  const parts = prompt.split(/(\r?\n)/);
  const lines = parts.filter((_, index) => index % 2 === 0);
  const terminators = parts.filter((_, index) => index % 2 === 1);
  const prose = classifyProse(lines);
  if (prose === undefined) return undefined;
  const blank = lines.map((line, index) => prose[index] === true && isBlank(line));
  let result = "";
  for (const [index, line] of lines.entries()) {
    const terminator = terminators[index] ?? "";
    if (!prose[index]) {
      result += line + terminator;
    } else if (blank[index]) {
      // Una secuencia de líneas vacías entre dos líneas de prosa se queda en una.
      if (blank[index - 1] === true && betweenProse(lines, prose, index)) continue;
      result += line + terminator;
    } else {
      // Los espacios finales solo se quitan si no siguen más líneas de texto: así se conserva el salto de Markdown.
      result += (isBlank(lines[index + 1] ?? "") ? line.replace(/[ \t]+$/, "") : line) + terminator;
    }
  }
  return result;
}

function isBlank(line: string): boolean {
  return /^[ \t]*$/.test(line);
}

/**
 * `true` si la línea es prosa (o una línea vacía fuera de un bloque de código o de JSON);
 * `undefined` si un bloque de código o un JSON no se cierra, o si hay un bloque HTML.
 */
function classifyProse(lines: readonly string[]): boolean[] | undefined {
  let fence: string | undefined;
  const json = new JsonScanner();
  let html = false;
  const prose = lines.map((line) => {
    if (fence !== undefined) {
      if (closesFence(line, fence)) fence = undefined;
      return false;
    }
    if (json.open) {
      json.scan(line);
      return false;
    }
    fence = openingFence(line);
    if (fence !== undefined) return false;
    if (opensHtmlBlock(line)) html = true;
    json.scan(line);
    if (json.open) return false;
    return isBlank(line) || isProseLine(line);
  });
  return fence === undefined && !json.open && !html ? prose : undefined;
}

/**
 * Inicio de un bloque HTML según CommonMark: hasta tres espacios de sangría y una etiqueta de apertura
 * o de cierre, un comentario, una instrucción de procesamiento, una declaración o una sección CDATA.
 * Cada tipo de bloque termina con una regla distinta, así que, en lugar de delimitarlo, se deja todo
 * el prompt sin cambios. Un marcador como `<SECRET_1>` no es una etiqueta: su nombre lleva `_`.
 * https://spec.commonmark.org/0.31.2/#html-blocks
 */
function opensHtmlBlock(line: string): boolean {
  return /^ {0,3}<(?:\/?[A-Za-z][A-Za-z0-9-]*(?:[\s>]|\/>|$)|!--|\?|![A-Za-z]|!\[CDATA\[)/.test(line);
}

/**
 * Sigue las llaves y corchetes abiertos de un JSON que ocupa varias líneas. Dentro de él, las cadenas
 * se recorren aparte para no contar las llaves que contienen. Todas sus líneas, desde la que lo abre
 * hasta la que lo cierra, se conservan tal cual.
 */
class JsonScanner {
  private depth = 0;
  private inString = false;
  private escaped = false;

  get open(): boolean {
    return this.depth > 0;
  }

  scan(line: string): void {
    for (const char of line) {
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (char === "\\") this.escaped = true;
        else if (char === '"') this.inString = false;
      } else if (char === '"' && this.open) {
        this.inString = true;
      } else if (char === "{" || char === "[") {
        this.depth++;
      } else if ((char === "}" || char === "]") && this.open) {
        this.depth--;
      }
    }
  }
}

/**
 * Valla de apertura de un bloque de código según CommonMark: hasta tres espacios de sangría y tres o más
 * acentos graves o virgulillas. Tras acentos graves, el texto de información no puede llevar otro acento grave.
 * https://spec.commonmark.org/0.31.2/#fenced-code-blocks
 */
function openingFence(line: string): string | undefined {
  const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match?.[1]) return undefined;
  if (match[1].startsWith("`") && match[2]?.includes("`")) return undefined;
  return match[1];
}

/** La valla de cierre usa el mismo carácter, es al menos igual de larga y no lleva texto detrás. */
function closesFence(line: string, fence: string): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  return match?.[1] !== undefined && match[1][0] === fence[0] && match[1].length >= fence.length;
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
