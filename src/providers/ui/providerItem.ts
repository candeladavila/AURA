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

export function toProviderItem(provider: ProviderView): ProviderItem {
  const lastChecked = provider.lastCheckedAt === undefined
    ? "nunca"
    : new Date(provider.lastCheckedAt).toLocaleString("es-ES");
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
  const visible = provider.maskedApiKey.slice(maskPrefix.length);
  const keyLabel = visible ? `clave terminada en ${visible}` : "clave guardada";
  return {
    ...base,
    description: provider.maskedApiKey,
    icon: status.icon,
    tooltip: [status.text, ...details].join("\n"),
    accessibilityLabel: `${provider.name}, ${status.text.toLowerCase()}, ${keyLabel}`,
  };
}
