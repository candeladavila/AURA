import { request } from "node:https";
import type { HttpResponse, Transport } from "./accountClient";

const TIMEOUT_MS = 15_000;

/**
 * Transporte real por HTTPS con `node:https`, que VS Code adapta a los certificados del sistema
 * desde la versión mínima de la extensión (1.95). `ca` solo se usa en las pruebas.
 */
export function httpsTransport(options: { ca?: string } = {}): Transport {
  return ({ method, url, headers, body, signal }) =>
    new Promise<HttpResponse>((resolve, reject) => {
      const req = request(
        url,
        { method, headers, signal, timeout: TIMEOUT_MS, ...(options.ca ? { ca: options.ca } : {}) },
        (response) => {
          let text = "";
          response.setEncoding("utf8");
          response.on("error", reject);
          response.on("data", (chunk: string) => (text += chunk));
          response.on("end", () => {
            try {
              resolve({ status: response.statusCode ?? 0, body: text ? JSON.parse(text) : undefined });
            } catch {
              resolve({ status: response.statusCode ?? 0, body: undefined });
            }
          });
        },
      );
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.on("error", reject);
      req.end(body);
    });
}
