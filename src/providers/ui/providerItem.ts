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

export function toProviderItem(_provider: ProviderView): ProviderItem {
  return { id: "", label: "", description: "", icon: "", tooltip: "", accessibilityLabel: "", contextValue: "" };
}
