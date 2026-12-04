import type { Transport } from "./accountClient";

/** Transporte con `fetch`. */
export function fetchTransport(): Transport {
  return async () => {
    throw new Error("No implementado");
  };
}
