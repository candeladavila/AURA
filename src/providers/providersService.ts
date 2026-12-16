import type { Memento } from "vscode";
import type { ChatEndpoint } from "../chat/sendPrompt";

export interface CatalogEntry {
  id: string;
  name: string;
  models: string[];
  chat?: ChatEndpoint;
}

export interface ProviderConfig extends Pick<CatalogEntry, "id" | "name" | "models"> {
  status: "unchecked" | "valid" | "invalid";
  lastCheckedAt?: string;
}

export interface ProviderView extends ProviderConfig {
  maskedApiKey?: string;
}

export type ConnectionResult =
  | { ok: true }
  | { ok: false; reason: "invalid-key" | "network" | "timeout" | "provider-error" };

/** Operaciones del contrato de HU09-T04 que utiliza el CRUD. */
export interface ProviderCredentials {
  saveApiKey(id: string, apiKey: string): Promise<void>;
  getApiKey(id: string): Promise<string | undefined>;
  deleteApiKey(id: string): Promise<void>;
  getMaskedApiKey(id: string): Promise<string | undefined>;
}

type CheckConnection = (id: string, apiKey: string) => Promise<ConnectionResult>;

export class ProviderValidationError extends Error {}

const stateKey = "aura.providers";
const catalog: CatalogEntry[] = [
  {
    id: "openai", name: "OpenAI", models: ["gpt-4.1", "gpt-4.1-mini"],
    chat: { url: "https://api.openai.com/v1/chat/completions", protocol: "chat-completions" },
  },
  {
    id: "anthropic", name: "Anthropic", models: ["claude-sonnet-5", "claude-haiku-4-5-20251001"],
    chat: { url: "https://api.anthropic.com/v1/messages", protocol: "anthropic-messages" },
  },
  {
    id: "gemini", name: "Gemini", models: ["gemini-3.6-flash", "gemini-3.5-flash-lite"],
    chat: { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", protocol: "chat-completions" },
  },
  {
    id: "groq", name: "Groq", models: ["openai/gpt-oss-20b", "openai/gpt-oss-120b"],
    chat: { url: "https://api.groq.com/openai/v1/chat/completions", protocol: "chat-completions" },
  },
  {
    id: "deepseek", name: "DeepSeek", models: ["deepseek-flash", "deepseek-v4-pro"],
    chat: { url: "https://api.deepseek.com/chat/completions", protocol: "chat-completions" },
  },
];

function catalogEntry(id: string): CatalogEntry {
  const provider = catalog.find((entry) => entry.id === id);
  if (!provider) throw new ProviderValidationError("El proveedor no está en el catálogo.");
  return provider;
}

function validateModels(provider: CatalogEntry, models: string[]): void {
  if (models.length === 0) throw new ProviderValidationError("Selecciona al menos un modelo.");
  if (new Set(models).size !== models.length || models.some((model) => !provider.models.includes(model))) {
    throw new ProviderValidationError("Selecciona modelos distintos del catálogo del proveedor.");
  }
}

function normalizeKey(apiKey: string): string {
  const key = apiKey.trim();
  if (!key) throw new ProviderValidationError("La API Key no puede estar vacía.");
  return key;
}

function configuredProvider(providers: ProviderConfig[], id: string): ProviderConfig {
  const provider = providers.find((entry) => entry.id === id);
  if (!provider) throw new ProviderValidationError("El proveedor no está configurado.");
  return provider;
}

export class ProvidersService {
  private pending: Promise<void> = Promise.resolve();

  constructor(
    private readonly state: Pick<Memento, "get" | "update">,
    private readonly credentials: ProviderCredentials,
    private readonly checkConnection: CheckConnection,
    private readonly removeBilling?: (id: string) => Promise<void>,
  ) {}

  async listCatalog(): Promise<CatalogEntry[]> {
    return catalog.map(({ id, name, models, chat }) => ({ id, name, models: [...models], ...(chat ? { chat: { ...chat } } : {}) }));
  }

  listProviders(): Promise<ProviderView[]> {
    return this.run(() => Promise.all(this.read().map(async (provider) => {
      const maskedApiKey = await this.credentials.getMaskedApiKey(provider.id);
      return maskedApiKey === undefined ? provider : { ...provider, maskedApiKey };
    })));
  }

  /** Lee las claves configuradas dentro del proceso de la extensión, en serie con sus cambios. */
  readChatApiKeys(): Promise<ReadonlyMap<string, string>> {
    return this.run(async () => {
      const entries = await Promise.all(this.read().map(async ({ id }) => {
        const key = await this.credentials.getApiKey(id);
        return key?.trim() ? [id, key] as const : undefined;
      }));
      return new Map(entries.filter((entry) => entry !== undefined));
    });
  }

  addProvider(id: string, models: string[], apiKey: string): Promise<ConnectionResult> {
    const selected = [...models];
    return this.run(async () => {
      const provider = catalogEntry(id);
      const providers = this.read();
      if (providers.some((entry) => entry.id === id)) {
        throw new ProviderValidationError("El proveedor ya está configurado.");
      }
      validateModels(provider, selected);
      return this.saveCheckedKey(providers, { id, name: provider.name, models: selected, status: "unchecked" }, apiKey);
    });
  }

  updateApiKey(id: string, apiKey: string): Promise<ConnectionResult> {
    return this.run(async () => {
      const providers = this.read();
      return this.saveCheckedKey(providers, configuredProvider(providers, id), apiKey);
    });
  }

  updateModels(id: string, models: string[]): Promise<void> {
    const selected = [...models];
    return this.run(async () => {
      const providers = this.read();
      const provider = configuredProvider(providers, id);
      validateModels(catalogEntry(id), selected);
      await this.write(providers.map((entry) => entry === provider ? { ...provider, models: selected } : entry));
    });
  }

  testConnection(id: string): Promise<ConnectionResult> {
    return this.run(async () => {
      const providers = this.read();
      const provider = configuredProvider(providers, id);
      const apiKey = await this.credentials.getApiKey(id);
      if (apiKey === undefined) throw new ProviderValidationError("El proveedor no tiene API Key.");
      const result = await this.checkConnection(id, apiKey).catch((): ConnectionResult => ({
        ok: false, reason: "provider-error",
      }));

      let status: ProviderConfig["status"] = "invalid";
      if (result.ok) status = "valid";
      const next = [...providers];
      next[providers.indexOf(provider)] = { ...provider, status, lastCheckedAt: new Date().toISOString() };
      await this.write(next);
      return result;
    });
  }

  deleteProvider(id: string): Promise<void> {
    return this.run(async () => {
      const providers = this.read();
      const provider = configuredProvider(providers, id);
      const previousKey = await this.credentials.getApiKey(id);
      await this.removeBilling?.(id);
      await this.credentials.deleteApiKey(id);
      await this.writeWithKeyRollback(providers.filter((entry) => entry !== provider), id, previousKey);
    });
  }

  private async saveCheckedKey(providers: ProviderConfig[], provider: ProviderConfig, apiKey: string): Promise<ConnectionResult> {
    const key = normalizeKey(apiKey);
    const result = await this.checkConnection(provider.id, key).catch((): ConnectionResult => ({
      ok: false, reason: "provider-error",
    }));
    if (!result.ok) return result;

    const exists = providers.includes(provider);
    const previousKey = exists ? await this.credentials.getApiKey(provider.id) : undefined;
    const updated: ProviderConfig = { ...provider, status: "valid", lastCheckedAt: new Date().toISOString() };
    const next = exists
      ? providers.map((entry) => entry === provider ? updated : entry)
      : [...providers, updated];
    await this.credentials.saveApiKey(provider.id, key);
    await this.writeWithKeyRollback(next, provider.id, previousKey);
    return { ok: true };
  }

  private async writeWithKeyRollback(providers: ProviderConfig[], id: string, previousKey: string | undefined): Promise<void> {
    try {
      await this.write(providers);
    } catch (error) {
      try {
        if (previousKey === undefined) await this.credentials.deleteApiKey(id);
        else await this.credentials.saveApiKey(id, previousKey);
      } catch {
        throw new Error("No se pudo guardar la configuración ni revertir el cambio de credenciales.");
      }
      throw error;
    }
  }

  private read(): ProviderConfig[] {
    return this.state.get<ProviderConfig[]>(stateKey, []).map(({ id, name, models, status, lastCheckedAt }) => ({
      id, name, models: [...models], status, ...(lastCheckedAt === undefined ? {} : { lastCheckedAt }),
    }));
  }

  private async write(providers: ProviderConfig[]): Promise<void> {
    const previous = this.read();
    try {
      await this.state.update(stateKey, providers);
    } catch {
      // Memento actualiza su caché antes de confirmar la persistencia.
      try {
        await this.state.update(stateKey, previous);
      } catch {
        throw new Error("No se pudo guardar ni restaurar la configuración anterior.");
      }
      throw new Error("No se pudo guardar la configuración.");
    }
  }

  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    this.pending = result.then(() => undefined, () => undefined);
    return result;
  }
}
