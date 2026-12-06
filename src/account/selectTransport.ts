import type { Transport } from "./accountClient";
import { fetchTransport } from "./fetchTransport";
import { httpsTransport } from "./httpsTransport";

export type TransportKind = "fetch" | "node:https";

/** Configuración de red de VS Code (`http.*`) que decide el transporte. */
export interface HttpSettings {
  get(section: "fetchAdditionalSupport"): unknown;
}

/**
 * Elige el transporte que confía en los certificados del sistema en esta versión de VS Code:
 * - con `http.fetchAdditionalSupport` (VS Code reciente), `fetch`. En Windows, `node:https`
 *   pierde ahí el cuerpo de las respuestas porque otra parte de VS Code las lee antes.
 * - sin ese ajuste (VS Code 1.95), `node:https`, porque `fetch` no usa los certificados del sistema.
 */
export function transportKind(http: HttpSettings): TransportKind {
  return http.get("fetchAdditionalSupport") === true ? "fetch" : "node:https";
}

export function selectTransport(http: HttpSettings): Transport {
  return transportKind(http) === "fetch" ? fetchTransport() : httpsTransport();
}
