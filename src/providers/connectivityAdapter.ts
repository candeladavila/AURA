import { ProviderError, validateConnectivity } from "../chat/sendPrompt";
import type { ConnectionResult } from "./providersService";

/**
 * Direcciones del listado de modelos con las que se comprueba cada proveedor. La comprobación de
 * Cada proveedor utiliza la autenticación correspondiente en la comprobación de HU09-T05.
 */
const defaultEndpoints: Readonly<Record<string, string>> = {
  openai: "https://api.openai.com/v1/models",
  groq: "https://api.groq.com/openai/v1/models",
  deepseek: "https://api.deepseek.com/models",
  anthropic: "https://api.anthropic.com/v1/models",
  gemini: "https://generativelanguage.googleapis.com/v1beta/models",
};

/** Proveedores cuya conexión se puede comprobar; la interfaz solo ofrece estos en el alta. */
export const checkableProviders: readonly string[] = Object.keys(defaultEndpoints);

type Failure = Extract<ConnectionResult, { ok: false }>;

const results: Record<Awaited<ReturnType<typeof validateConnectivity>>, ConnectionResult> = {
  valid: { ok: true },
  invalid: { ok: false, reason: "invalid-key" },
  network_error: { ok: false, reason: "network" },
  provider_error: { ok: false, reason: "provider-error" },
};

const thrownReasons: Record<ProviderError["code"], Failure["reason"]> = {
  AUTHENTICATION: "invalid-key",
  NETWORK: "network",
  PROVIDER: "provider-error",
  ENDPOINT: "provider-error",
  SUBSCRIPTION_ACCESS: "invalid-key",
  SUBSCRIPTION_LIMIT: "provider-error",
};

/**
 * Adapta la comprobación de conectividad de HU09-T05 al contrato `checkConnection` del servicio
 * de proveedores de HU09-T03. Nunca lanza: cualquier error se convierte en un resultado de fallo
 * sin su texto, que podría contener la clave (RNF-01).
 */
export function createConnectionChecker(
  options: { endpoints?: Readonly<Record<string, string>>; validate?: typeof validateConnectivity } = {},
): (providerId: string, apiKey: string) => Promise<ConnectionResult> {
  const endpoints = options.endpoints ?? defaultEndpoints;
  const validate = options.validate ?? validateConnectivity;
  return async (providerId, apiKey) => {
    const modelsUrl = endpoints[providerId];
    if (modelsUrl === undefined) return { ok: false, reason: "provider-error" };
    try {
      return results[await validate({ id: providerId, modelsUrl }, { apiKey })];
    } catch (error) {
      if (error instanceof ProviderError) return { ok: false, reason: thrownReasons[error.code] };
      return { ok: false, reason: "provider-error" };
    }
  };
}
