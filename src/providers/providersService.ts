import type { Memento } from "vscode";

export interface CatalogEntry {
  id: string;
  name: string;
  models: string[];
}

export interface ProviderConfig extends CatalogEntry {
  status: "unchecked" | "valid" | "invalid";
  lastCheckedAt?: string;
}

export interface ProviderView extends ProviderConfig {
  maskedApiKey?: string;
}

export type ConnectionResult =
  | { ok: true }
  | { ok: false; reason: "invalid-key" | "network" | "timeout" | "provider-error" };

export interface ProviderCredentials {
  saveApiKey(id: string, apiKey: string): Promise<void>;
  getApiKey(id: string): Promise<string | undefined>;
  deleteApiKey(id: string): Promise<void>;
  getMaskedApiKey(id: string): Promise<string | undefined>;
}

type CheckConnection = (id: string, apiKey: string) => Promise<ConnectionResult>;

export class ProviderValidationError extends Error {}

export class ProvidersService {
  constructor(
    _state: Pick<Memento, "get" | "update">,
    _credentials: ProviderCredentials,
    _checkConnection: CheckConnection,
  ) {}

  async listCatalog(): Promise<CatalogEntry[]> { return []; }
  async listProviders(): Promise<ProviderView[]> { return []; }
  async addProvider(_id: string, _models: string[], _apiKey: string): Promise<ConnectionResult> {
    return { ok: false, reason: "provider-error" };
  }
  async updateApiKey(_id: string, _apiKey: string): Promise<ConnectionResult> {
    return { ok: false, reason: "provider-error" };
  }
  async updateModels(_id: string, _models: string[]): Promise<void> {}
  async deleteProvider(_id: string): Promise<void> {}
}
