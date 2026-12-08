import type { MaskedText } from "../masking/mask-secrets";
import type { QueryCategory } from "./categories";

/** Palabra completa: ni letras, ni números, ni `_` a los lados, también con tildes. */
const word = (pattern: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${pattern})(?![\\p{L}\\p{N}_])`, "iu");

/** Reglas del prototipo de HU12-T01 (docs/investigacion/hu12-prototipo-reglas.md). */
const RULES: Readonly<Record<QueryCategory, readonly RegExp[]>> = {
  depuracion: [word("error"), word("falla|fallan|fallar|depura|depurar|excepci[oó]n")],
  implementacion: [word("implementa|implemento|crea|escribe|programa"), word("funci[oó]n|clase|m[eé]todo")],
  pruebas: [word("prueba|pruebas|test|tests|vitest"), word("cobertura|verifica")],
  explicacion: [word("explica|explicar|describe|significa"), word("qu[eé] es|c[oó]mo funciona")],
};

/** Los marcadores de secreto son opacos: su texto no cuenta como palabras del prompt. */
const MARKER = /<SECRET_[^<>\s]*>/g;

/** Nivel 0 del enrutador: decide solo si coincide exactamente una categoría (ADR-006). */
export function classifyByRules(prompt: MaskedText): QueryCategory | undefined {
  const text = prompt.replace(MARKER, " ");
  const found = (Object.keys(RULES) as QueryCategory[])
    .filter((category) => RULES[category].some((rule) => rule.test(text)));
  return found.length === 1 ? found[0] : undefined;
}
