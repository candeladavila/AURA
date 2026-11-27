import type { ProvidersService } from "../providersService";
import { toProviderItem, type ProviderItem } from "./providerItem";

/** Dependencias de la lista; en la extensión las aporta la API de VS Code. */
export interface ProvidersListDeps {
  service: Pick<ProvidersService, "listProviders">;
  setContext(key: string, value: boolean): PromiseLike<unknown>;
  withProgress<T>(task: () => Promise<T>): PromiseLike<T>;
}

export class ProvidersList {
  constructor(private readonly deps: ProvidersListDeps) {}

  /** Carga los proveedores y actualiza las claves de contexto de los estados vacío y de error. */
  async load(): Promise<ProviderItem[]> {
    try {
      const providers = await this.deps.withProgress(() => this.deps.service.listProviders());
      await this.deps.setContext("aura.providers.loadError", false);
      await this.deps.setContext("aura.providers.empty", providers.length === 0);
      return providers.map(toProviderItem);
    } catch {
      // El error no se registra: podría contener datos sensibles (RNF-01).
      await this.deps.setContext("aura.providers.empty", false);
      await this.deps.setContext("aura.providers.loadError", true);
      return [];
    }
  }
}
