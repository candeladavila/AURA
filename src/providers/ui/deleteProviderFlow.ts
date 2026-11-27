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

const confirmLabel = "Eliminar";

/** Eliminación de un proveedor tras confirmarla en un diálogo modal (ADR-007). */
export async function runDeleteProvider(deps: DeleteProviderDeps, providerId: string): Promise<void> {
  const provider = (await deps.service.listProviders()).find((entry) => entry.id === providerId);
  if (!provider) return;

  const answer = await deps.ui.showWarningMessage(
    `¿Eliminar ${provider.name}?`,
    { modal: true, detail: "Se borrará su configuración y su API Key de este equipo. Esta acción no se puede deshacer." },
    confirmLabel,
  );
  if (answer !== confirmLabel) return;

  try {
    await deps.ui.withProgress(`Eliminando ${provider.name}…`, () => deps.service.deleteProvider(provider.id));
  } catch {
    // El error no se muestra ni se registra: podría contener datos sensibles (RNF-01).
    void deps.ui.showErrorMessage(`No se pudo eliminar ${provider.name}. Inténtalo de nuevo.`);
    return;
  }
  deps.onChanged();
  void deps.ui.showInformationMessage(`Se ha eliminado ${provider.name}.`);
}
