import type { ProviderView } from "../providers/providersService";
import type { ChatEndpoint } from "./sendPrompt";
import { samePair, type ModelPair } from "./pairChooser";

/** Opción del selector: una pareja de proveedor y modelo, con su disponibilidad. */
export interface PairOption extends ModelPair {
  readonly providerName: string;
  readonly modelLabel?: string;
  readonly available: boolean;
  readonly reason?: string;
}

const invalidKeyReason = "clave inválida, revísala en Proveedores";

/**
 * Parejas que ofrece el selector: los modelos de cada proveedor configurado con clave guardada y dirección
 * de chat. Los de clave inválida se ofrecen como no disponibles, con su motivo. Nunca incluye la clave.
 */
export function listPairOptions(
  providers: readonly ProviderView[],
  chatEndpoints: Readonly<Record<string, string | ChatEndpoint>>,
): PairOption[] {
  return providers
    .filter((provider) => provider.maskedApiKey !== undefined && Object.hasOwn(chatEndpoints, provider.id))
    .flatMap((provider) => provider.models.map((model) => toOption(provider, model)));
}

function toOption(provider: ProviderView, model: string): PairOption {
  const option = { providerId: provider.id, providerName: provider.name, model };
  if (provider.status === "invalid") return { ...option, available: false, reason: invalidKeyReason };
  return { ...option, available: true };
}

/** Indica si la pareja está entre las opciones que se pueden elegir. */
export function isAvailablePair(pair: ModelPair, options: readonly PairOption[]): boolean {
  return options.some((option) => option.available && samePair(option, pair));
}
