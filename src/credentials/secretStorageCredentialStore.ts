import type * as vscode from "vscode";
import type { CredentialStore } from "./credentialStore";
import { maskApiKey } from "./maskApiKey";

/** Parte de `SecretStorage` que usa el almacén, para poder probarlo con un doble. */
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

const keyFor = (providerId: string) => `aura.apiKey.${providerId}`;
const INDEX_KEY = "aura.apiKeyIndex";

/** Implementación de `CredentialStore` sobre el `SecretStorage` de VS Code (ADR-004, ADR-007). */
export class SecretStorageCredentialStore implements CredentialStore {
  constructor(private readonly secrets: SecretStorageLike) {}

  async saveApiKey(providerId: string, apiKey: string): Promise<void> {
    await this.secrets.store(keyFor(providerId), apiKey.trim());
    const index = await this.readIndex();
    if (!index.includes(providerId)) {
      await this.writeIndex([...index, providerId]);
    }
  }

  async getApiKey(providerId: string): Promise<string | undefined> {
    return this.secrets.get(keyFor(providerId));
  }

  async deleteApiKey(providerId: string): Promise<void> {
    await this.secrets.delete(keyFor(providerId));
    const index = await this.readIndex();
    if (index.includes(providerId)) {
      await this.writeIndex(index.filter((id) => id !== providerId));
    }
  }

  async hasApiKey(providerId: string): Promise<boolean> {
    return (await this.getApiKey(providerId)) !== undefined;
  }

  async listProvidersWithKey(): Promise<string[]> {
    return (await this.readIndex()).sort();
  }

  async getMaskedApiKey(providerId: string): Promise<string | undefined> {
    const apiKey = await this.getApiKey(providerId);
    return apiKey === undefined ? undefined : maskApiKey(apiKey);
  }

  private async readIndex(): Promise<string[]> {
    const raw = await this.secrets.get(INDEX_KEY);
    return raw === undefined ? [] : (JSON.parse(raw) as string[]);
  }

  private async writeIndex(index: string[]): Promise<void> {
    await this.secrets.store(INDEX_KEY, JSON.stringify(index));
  }
}
