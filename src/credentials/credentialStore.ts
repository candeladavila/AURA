/** Almacén de API Keys de proveedores. Es el contrato entre HU09-T04 y HU09-T03 (ADR-007). */
export interface CredentialStore {
  /** Guarda la API Key del proveedor. Si ya existía, la sustituye. */
  saveApiKey(providerId: string, apiKey: string): Promise<void>;

  /** Devuelve la API Key en claro, o undefined si el proveedor no tiene clave. */
  getApiKey(providerId: string): Promise<string | undefined>;

  /** Borra la API Key del proveedor. Si no existía, no hace nada y no falla. */
  deleteApiKey(providerId: string): Promise<void>;

  /** Indica si el proveedor tiene una API Key guardada. */
  hasApiKey(providerId: string): Promise<boolean>;

  /** Devuelve los identificadores de los proveedores con clave guardada, ordenados alfabéticamente. Nunca devuelve claves. */
  listProvidersWithKey(): Promise<string[]>;

  /** Devuelve la API Key enmascarada, o undefined si el proveedor no tiene clave. */
  getMaskedApiKey(providerId: string): Promise<string | undefined>;
}
