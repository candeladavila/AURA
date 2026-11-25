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

/** El identificador del proveedor está vacío o no cumple el formato del ADR-007. */
export class InvalidProviderIdError extends Error {
  override readonly name = "InvalidProviderIdError";

  constructor() {
    super("El identificador del proveedor no es válido.");
  }
}

/** La API Key está vacía o solo tiene espacios. El mensaje nunca incluye la clave. */
export class InvalidApiKeyError extends Error {
  override readonly name = "InvalidApiKeyError";

  constructor() {
    super("La API Key no puede estar vacía.");
  }
}

/** El almacén seguro del sistema no está disponible. El mensaje nunca incluye la clave. */
export class CredentialStoreUnavailableError extends Error {
  override readonly name = "CredentialStoreUnavailableError";

  constructor() {
    super("No se puede acceder al almacén seguro del sistema.");
  }
}
