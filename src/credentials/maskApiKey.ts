const MASK = "••••••••";
const VISIBLE_CHARACTERS = 4;
const MIN_LENGTH_TO_SHOW_SUFFIX = 16;

/**
 * Devuelve la API Key enmascarada según el formato del ADR-007: 8 puntos y los
 * 4 últimos caracteres, o solo los 8 puntos si la clave tiene menos de 16.
 */
export function maskApiKey(apiKey: string): string {
  if (apiKey.length < MIN_LENGTH_TO_SHOW_SUFFIX) {
    return MASK;
  }
  return MASK + apiKey.slice(-VISIBLE_CHARACTERS);
}
