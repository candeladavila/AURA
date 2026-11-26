import type { ProvidersService } from "../providersService";

export interface DeleteProviderDeps {
  service: Pick<ProvidersService, "listProviders" | "deleteProvider">;
  ui: {
    showWarningMessage(message: string, options: { modal: true; detail: string }, ...items: string[]): PromiseLike<string | undefined>;
    showInformationMessage(message: string): PromiseLike<unknown>;
    showErrorMessage(message: string): PromiseLike<unknown>;
    withProgress<T>(title: string, task: () => Promise<T>): PromiseLike<T>;
  };
  /** Avisa de que la lista ha cambiado para refrescar la vista. */
  onChanged(): void;
}

export async function runDeleteProvider(_deps: DeleteProviderDeps, _providerId: string): Promise<void> {}
