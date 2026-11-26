import type { ProvidersService } from "../providersService";
import type { ProviderItem } from "./providerItem";

/** Dependencias de la lista; en la extensión las aporta la API de VS Code. */
export interface ProvidersListDeps {
  service: Pick<ProvidersService, "listProviders">;
  setContext(key: string, value: boolean): PromiseLike<unknown>;
  withProgress<T>(task: () => Promise<T>): PromiseLike<T>;
}

export class ProvidersList {
  constructor(private readonly deps: ProvidersListDeps) {}

  async load(): Promise<ProviderItem[]> {
    return [];
  }
}
