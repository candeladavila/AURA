import type * as vscode from "vscode";
import {
  CredentialStoreUnavailableError,
  InvalidApiKeyError,
  InvalidProviderIdError,
  type CredentialStore,
} from "./credentialStore";
import { maskApiKey } from "./maskApiKey";

/** Parte de `SecretStorage` que usa el almacén, para poder probarlo con un doble. */
export type SecretStorageLike = Pick<vscode.SecretStorage, "get" | "store" | "delete">;

const keyFor = (providerId: string) => `aura.apiKey.${providerId}`;
const INDEX_KEY = "aura.apiKeyIndex";
const PROVIDER_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

function assertValidProviderId(providerId: string): void {
  if (!PROVIDER_ID_PATTERN.test(providerId)) {
    throw new InvalidProviderIdError();
  }
}

/** Implementación de `CredentialStore` sobre el `SecretStorage` de VS Code (ADR-004, ADR-007). */
export class SecretStorageCredentialStore implements CredentialStore {
  /** Cola de escrituras: guardar y borrar se hacen en serie para no perder entradas del índice. */
  private writes: Promise<unknown> = Promise.resolve();

  constructor(private readonly secrets: SecretStorageLike) {}

  async saveApiKey(providerId: string, apiKey: string): Promise<void> {
    assertValidProviderId(providerId);
    const trimmedKey = apiKey.trim();
    if (trimmedKey === "") {
      throw new InvalidApiKeyError();
    }
    await this.inSeries(async () => {
      await this.safely(() => this.secrets.store(keyFor(providerId), trimmedKey));
      await this.updateIndex((index) => (index.includes(providerId) ? index : [...index, providerId]));
    });
  }

  async getApiKey(providerId: string): Promise<string | undefined> {
    assertValidProviderId(providerId);
    return this.safely(() => this.secrets.get(keyFor(providerId)));
  }

  async deleteApiKey(providerId: string): Promise<void> {
    assertValidProviderId(providerId);
    await this.inSeries(async () => {
      await this.safely(() => this.secrets.delete(keyFor(providerId)));
      await this.updateIndex((index) => index.filter((id) => id !== providerId));
    });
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
    const raw = await this.safely(() => this.secrets.get(INDEX_KEY));
    return raw === undefined ? [] : (JSON.parse(raw) as string[]);
  }

  /** Aplica el cambio al índice y solo lo escribe si ha cambiado. */
  private async updateIndex(change: (index: string[]) => string[]): Promise<void> {
    const index = await this.readIndex();
    const updated = change(index);
    if (updated.length !== index.length) {
      await this.safely(() => this.secrets.store(INDEX_KEY, JSON.stringify(updated)));
    }
  }

  /** Traduce cualquier fallo del almacén a un error con mensaje fijo, sin el error original. */
  private async safely<T>(operation: () => Thenable<T>): Promise<T> {
    try {
      return await operation();
    } catch {
      throw new CredentialStoreUnavailableError();
    }
  }

  /** Ejecuta la escritura cuando han terminado las anteriores, aunque alguna haya fallado. */
  private inSeries<T>(write: () => Promise<T>): Promise<T> {
    const result = this.writes.then(write, write);
    this.writes = result.catch(() => undefined);
    return result;
  }
}
