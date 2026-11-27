import type { ProviderView } from "../providersService";

/** Datos de un elemento de la vista de proveedores, sin depender de la API de VS Code. */
export interface ProviderItem {
  id: string;
  label: string;
  description: string;
  icon: string;
  tooltip: string;
  accessibilityLabel: string;
  contextValue: string;
}

const statusDisplay = {
  unchecked: { icon: "circle-outline", text: "Sin comprobar" },
  valid: { icon: "pass", text: "Conexión correcta" },
  invalid: { icon: "error", text: "La última comprobación falló" },
} as const;

const maskPrefix = "••••••••";

/** Caracteres visibles de una clave enmascarada (ADR-007), o cadena vacía si no muestra ninguno. */
export function visibleKeyEnd(maskedApiKey: string): string {
  return maskedApiKey.slice(maskPrefix.length);
}

export function toProviderItem(provider: ProviderView): ProviderItem {
  let lastChecked = "nunca";
  if (provider.lastCheckedAt !== undefined) lastChecked = new Date(provider.lastCheckedAt).toLocaleString("es-ES");
  const details = [`Modelos: ${provider.models.join(", ")}`, `Última comprobación: ${lastChecked}`];
  const base = { id: provider.id, label: provider.name, contextValue: "provider" };

  if (provider.maskedApiKey === undefined) {
    return {
      ...base,
      description: "Sin API Key",
      icon: "warning",
      tooltip: ["Este proveedor no tiene API Key. Edítalo para añadirla.", ...details].join("\n"),
      accessibilityLabel: `${provider.name}, sin API Key`,
    };
  }

  const status = statusDisplay[provider.status];
  const visible = visibleKeyEnd(provider.maskedApiKey);
  let keyLabel = "clave guardada";
  if (visible) keyLabel = `clave terminada en ${visible}`;
  return {
    ...base,
    description: provider.maskedApiKey,
    icon: status.icon,
    tooltip: [status.text, ...details].join("\n"),
    accessibilityLabel: `${provider.name}, ${status.text.toLowerCase()}, ${keyLabel}`,
  };
}
