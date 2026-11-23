/**
 * Catálogo de patrones de detección de secretos (RF-11, ADR-005).
 *
 * Cada patrón localiza el valor del secreto, no el contexto que lo rodea, para
 * que el enmascarado sustituya solo ese tramo y conserve el resto del prompt.
 * Los límites conocidos de cada patrón están en docs/patrones-de-secretos.md.
 */

export type SecretPatternId =
  | "aws-access-key-id"
  | "github-token"
  | "generic-quoted-assignment"
  | "generic-unquoted-assignment"
  | "private-key"
  | "jwt"
  | "url-credentials"
  | "anthropic-api-key"
  | "openai-api-key"
  | "google-api-key"
  | "openrouter-api-key"
  | "huggingface-token"
  | "docker-hub-token"
  | "gitlab-token"
  | "npm-token"
  | "pypi-token"
  | "stripe-secret-key"
  | "slack-token"
  | "slack-webhook"
  | "groq-api-key"
  | "xai-api-key";

export interface SecretPattern {
  readonly id: SecretPatternId;
  /** Tipo de secreto, legible para informes e incidencias (nunca el valor). */
  readonly description: string;
  /**
   * Expresión regular que localiza el secreto. Si tiene un grupo con nombre
   * `secret`, el secreto es ese grupo; si no, la coincidencia completa.
   */
  readonly regex: RegExp;
  /**
   * Entropía de Shannon mínima del valor, en bits por carácter. Descarta
   * valores de ejemplo o repetitivos en patrones sin prefijo reconocible.
   */
  readonly minEntropy?: number;
}

/** Tramo de texto que contiene un secreto. `end` es exclusivo. */
export interface SecretMatch {
  readonly patternId: SecretPatternId;
  readonly start: number;
  readonly end: number;
  readonly value: string;
}

/** Carácter que puede formar parte de un nombre de variable o clave. */
const NAME_CHAR = "[A-Za-z0-9_.-]";

/**
 * Expresión que reconoce un nombre de variable o clave que sugiere un secreto:
 * contiene una de estas palabras, con cualquier prefijo o sufijo
 * (`DB_PASSWORD`, `apiKeyProd`...).
 *
 * El nombre se consume entero desde su primer carácter, y la palabra clave se
 * comprueba con un lookahead. Así cada nombre se evalúa una sola vez y una
 * cadena larga de palabras clave no provoca backtracking catastrófico.
 */
const SECRET_NAME_PATTERN =
  `(?<!${NAME_CHAR})` +
  `(?=${NAME_CHAR}*?(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?key))` +
  `${NAME_CHAR}+`;

/**
 * Lookahead que descarta los valores que son referencias a otro valor, no
 * secretos: `${VAR}`, `$(cmd)`, `$var` (solo si es el valor entero),
 * `<tu-clave>`, `{{var}}` y `%VAR%`.
 */
const NOT_A_REFERENCE =
  "(?!\\$\\{|\\$\\(|\\$[A-Za-z_][A-Za-z0-9_]*(?=[\"'`\\s]|$)|<[^>]*>|\\{\\{|%[A-Za-z_]+%)";

/** Entropía mínima de las asignaciones genéricas (ver docs/patrones-de-secretos.md). */
const GENERIC_MIN_ENTROPY = 3;

export const SECRET_PATTERNS: readonly SecretPattern[] = [
  {
    id: "aws-access-key-id",
    description: "ID de clave de acceso de AWS",
    regex: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  },
  {
    id: "github-token",
    description: "Token de GitHub",
    // Termina en cualquier carácter no alfanumérico, también "_".
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36,251}|github_pat_[A-Za-z0-9]{22}_[A-Za-z0-9]{59})(?![A-Za-z0-9])/,
  },
  {
    id: "anthropic-api-key",
    description: "API Key de Anthropic",
    regex: /\bsk-ant-[a-z]+\d{2}-[A-Za-z0-9_-]{32,}/,
  },
  {
    id: "openrouter-api-key",
    description: "API Key de OpenRouter",
    regex: /\bsk-or-v1-[0-9a-f]{64}(?![A-Za-z0-9_-])/,
  },
  {
    // DeepSeek y otros proveedores compatibles usan el mismo formato `sk-` y no
    // se pueden distinguir de OpenAI (docs/investigacion/claves-habituales.md).
    id: "openai-api-key",
    description: "API Key con prefijo sk- (OpenAI o compatible)",
    regex: /\bsk-(?!ant-|or-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/,
  },
  {
    id: "google-api-key",
    description: "API Key de Google Cloud",
    regex: /\bAIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/,
  },
  // Groq y xAI no documentan el formato de sus claves: los patrones salen de
  // herramientas de terceros y usan mínimos holgados (formato no confirmado).
  {
    id: "groq-api-key",
    description: "API Key de Groq",
    regex: /\bgsk_[A-Za-z0-9]{40,}/,
  },
  {
    id: "xai-api-key",
    description: "API Key de xAI",
    regex: /\bxai-[A-Za-z0-9_]{70,}/,
  },
  // Formatos de herramientas de desarrollo. Cuando la longitud exacta no está en
  // una fuente oficial se exige un mínimo, para que una clave algo más larga no
  // se escape (docs/investigacion/claves-habituales.md).
  {
    id: "huggingface-token",
    description: "Token de Hugging Face",
    regex: /\bhf_[A-Za-z0-9]{34,}(?![A-Za-z0-9])/,
  },
  {
    id: "docker-hub-token",
    description: "Token de acceso de Docker Hub",
    regex: /\bdckr_(?:pat|oat)_[A-Za-z0-9_-]{20,}/,
  },
  {
    id: "gitlab-token",
    description: "Token de GitLab",
    regex: /\bgl(?:pat|dt|rtr?|ptt)-[A-Za-z0-9_-]{20,}(?:\.[0-9a-z]{9})?(?![A-Za-z0-9_-])/,
  },
  {
    id: "npm-token",
    description: "Token de acceso de npm",
    regex: /\bnpm_[A-Za-z0-9]{36,}(?![A-Za-z0-9])/,
  },
  {
    id: "pypi-token",
    description: "Token de API de PyPI",
    regex: /\bpypi-AgE[A-Za-z0-9_=-]{50,}/,
  },
  {
    // Las claves publicables (`pk_`) se dejan fuera: Stripe las considera seguras de exponer.
    id: "stripe-secret-key",
    description: "Clave secreta o restringida de Stripe",
    regex: /\b[rs]k_(?:live|test)_[A-Za-z0-9]{20,}/,
  },
  {
    id: "slack-token",
    description: "Token de Slack",
    regex: /\b(?:xox[bp]|(?:xoxe\.)?xapp|xwfp)-[A-Za-z0-9-]{20,}/,
  },
  {
    // Solo el último tramo es secreto; los identificadores de equipo y canal se conservan.
    id: "slack-webhook",
    description: "URL de webhook entrante de Slack",
    regex:
      /\bhttps:\/\/hooks\.slack(?:-gov)?\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/(?<secret>[A-Za-z0-9]{24})(?![A-Za-z0-9])/,
  },
  {
    id: "private-key",
    description: "Clave privada (PEM u OpenSSH)",
    // El cuerpo no puede contener "-----": así cada BEGIN sin cierre se abandona
    // en el siguiente bloque en vez de recorrer el resto del texto (coste lineal).
    regex: /-----BEGIN (?<label>[A-Z0-9 ]*PRIVATE KEY)-----(?:[^-]|-(?!----))*-----END \k<label>-----/,
  },
  {
    id: "jwt",
    description: "JSON Web Token",
    // La firma puede estar vacía (alg "none"), pero el punto que la precede no.
    regex: /\beyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/,
  },
  {
    id: "url-credentials",
    description: "Contraseña en una URL",
    regex: new RegExp(
      // El esquema se limita a 32 caracteres: sin límite, un texto largo de letras,
      // puntos o guiones ("sk-sk-…", "a.b.c…") se recorre entero en cada inicio de
      // palabra buscando "://", y el coste es cuadrático.
      // La contraseña llega hasta la última "@" antes del host, por si contiene una "@" sin codificar.
      `\\b[a-z][a-z0-9+.-]{0,31}://[^\\s:/?#@]+:${NOT_A_REFERENCE}(?<secret>[^\\s/?#]+)@`,
      "i",
    ),
  },
  {
    id: "generic-quoted-assignment",
    description: "Secreto asignado entre comillas",
    regex: new RegExp(
      `${SECRET_NAME_PATTERN}["']?\\s*(?::=|=>|[:=])\\s*(?<quote>["'\`])${NOT_A_REFERENCE}(?<secret>[^"'\`\\s]{8,})\\k<quote>`,
      "i",
    ),
    minEntropy: GENERIC_MIN_ENTROPY,
  },
  {
    id: "generic-unquoted-assignment",
    description: "Secreto asignado en un fichero de configuración",
    regex: new RegExp(
      `^[ \\t]*(?:export[ \\t]+)?${SECRET_NAME_PATTERN}[ \\t]*[:=][ \\t]*${NOT_A_REFERENCE}(?<secret>[^\\s"'\`#()]{8,})(?=\\s|$)`,
      "im",
    ),
    minEntropy: GENERIC_MIN_ENTROPY,
  },
];

/** Devuelve, en orden de aparición, los secretos que `pattern` encuentra en `text`. */
export function matchSecrets(pattern: SecretPattern, text: string): SecretMatch[] {
  // Se recompila con los flags `g` (todas las coincidencias) y `d` (índices de
  // grupos) para no depender de los flags ni del estado del patrón original.
  const flags = new Set(pattern.regex.flags);
  flags.add("g");
  flags.add("d");
  const regex = new RegExp(pattern.regex.source, [...flags].join(""));

  const found: SecretMatch[] = [];
  for (const match of text.matchAll(regex)) {
    const [start, end] = match.indices?.groups?.["secret"] ?? match.indices![0]!;
    const value = text.slice(start, end);
    if (pattern.minEntropy !== undefined && shannonEntropy(value) < pattern.minEntropy) {
      continue;
    }
    found.push({ patternId: pattern.id, start, end, value });
  }
  return found;
}

/** Entropía de Shannon de `value`, en bits por carácter. */
function shannonEntropy(value: string): number {
  const counts = new Map<string, number>();
  for (const char of value) {
    counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  const length = [...value].length;
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}
