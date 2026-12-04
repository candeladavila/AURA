import type { Transport } from "./accountClient";

/** Transporte real por HTTPS. */
export function httpsTransport(_options: { ca?: string } = {}): Transport {
  return async () => {
    throw new Error("No implementado");
  };
}
