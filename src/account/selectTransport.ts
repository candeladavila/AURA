import type { Transport } from "./accountClient";

export type TransportKind = "fetch" | "node:https";

/** Configuración de red de VS Code que decide el transporte. */
export interface HttpSettings {
  get(section: "fetchAdditionalSupport"): unknown;
}

/** Elige el transporte que confía en los certificados del sistema en esta versión de VS Code. */
export function transportKind(_http: HttpSettings): TransportKind {
  throw new Error("No implementado");
}

export function selectTransport(_http: HttpSettings): Transport {
  throw new Error("No implementado");
}
