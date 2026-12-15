import type { HttpResponse, Transport } from "./accountClient";

const TIMEOUT_MS = 15_000;

/**
 * Transporte real con `fetch`, el mismo que usa el resto de la extensión. VS Code lo adapta a los
 * certificados del sistema, así que confía en el certificado local de mkcert tras `mkcert -install`.
 */
export function fetchTransport(): Transport {
  return async ({ method, url, headers, body, signal }): Promise<HttpResponse> => {
    const controller = signal === undefined ? new AbortController() : undefined;
    const timeout = controller && setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method,
        headers,
        redirect: "error",
        signal: signal ?? controller?.signal ?? null,
        ...(body === undefined ? {} : { body }),
      });
      const text = await response.text();
      return { status: response.status, body: parseJson(text) };
    } finally {
      clearTimeout(timeout);
    }
  };
}

function parseJson(text: string): unknown {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}
