import type * as vscode from "vscode";
import type { CredentialStore } from "./credentialStore";

/** Parte de `SecretStorage` que usa el almacén, para poder probarlo con un doble. */
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

/** Implementación de `CredentialStore` sobre el `SecretStorage` de VS Code (ADR-004, ADR-007). */
export class SecretStorageCredentialStore implements CredentialStore {
  constructor(private readonly secrets: SecretStorageLike) {}

  async saveApiKey(_providerId: string, _apiKey: string): Promise<void> {
    throw new Error("No implementado");
  }

  async getApiKey(_providerId: string): Promise<string | undefined> {
    throw new Error("No implementado");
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
