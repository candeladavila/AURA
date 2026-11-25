import type * as vscode from "vscode";
import type { CredentialStore } from "./credentialStore";
import { maskApiKey } from "./maskApiKey";

/** Parte de `SecretStorage` que usa el almacén, para poder probarlo con un doble. */
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

const keyFor = (providerId: string) => `aura.apiKey.${providerId}`;

/** Implementación de `CredentialStore` sobre el `SecretStorage` de VS Code (ADR-004, ADR-007). */
export class SecretStorageCredentialStore implements CredentialStore {
  constructor(private readonly secrets: SecretStorageLike) {}

  async saveApiKey(providerId: string, apiKey: string): Promise<void> {
    await this.secrets.store(keyFor(providerId), apiKey.trim());
  }

  async getApiKey(providerId: string): Promise<string | undefined> {
    return this.secrets.get(keyFor(providerId));
  }

  async deleteApiKey(providerId: string): Promise<void> {
    await this.secrets.delete(keyFor(providerId));
  }

  async hasApiKey(providerId: string): Promise<boolean> {
    return (await this.getApiKey(providerId)) !== undefined;
  }

  async listProvidersWithKey(): Promise<string[]> {
    throw new Error("No implementado");
  }

  async getMaskedApiKey(providerId: string): Promise<string | undefined> {
    const apiKey = await this.getApiKey(providerId);
    return apiKey === undefined ? undefined : maskApiKey(apiKey);
  }
}
