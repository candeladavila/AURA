import type { Transport } from "./accountClient";

/** Transporte real por HTTPS. `ca` añade una autoridad de certificación (por ejemplo, la de mkcert). */
export function httpsTransport(_options: { ca?: string } = {}): Transport {
  return async () => {
    throw new Error("No implementado");
  };
}
