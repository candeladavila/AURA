import { validateConnectivity } from "../chat/sendPrompt";
import type { ConnectionResult } from "./providersService";

/** Proveedores cuya conexión se puede comprobar. */
export const checkableProviders: readonly string[] = [];

export function createConnectionChecker(
  _options: { endpoints?: Readonly<Record<string, string>>; validate?: typeof validateConnectivity } = {},
): (providerId: string, apiKey: string) => Promise<ConnectionResult> {
  return async () => { throw new Error("Sin implementar"); };
}
