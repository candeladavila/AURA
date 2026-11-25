import type * as vscode from "vscode";
import type { CredentialStore } from "./credentialStore";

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

  async deleteApiKey(_providerId: string): Promise<void> {
    throw new Error("No implementado");
  }

  async hasApiKey(_providerId: string): Promise<boolean> {
    throw new Error("No implementado");
  }

  async listProvidersWithKey(): Promise<string[]> {
    throw new Error("No implementado");
  }

  async getMaskedApiKey(_providerId: string): Promise<string | undefined> {
    throw new Error("No implementado");
  }
}
