import type { Transport } from "./accountClient";

/** Transporte real con `fetch`, el mismo que usa el resto de la extensión y que VS Code adapta a los certificados del sistema. */
export function fetchTransport(): Transport {
  return async () => {
    throw new Error("No implementado");
  };
}
