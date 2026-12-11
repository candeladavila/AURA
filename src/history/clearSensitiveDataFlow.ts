import type { HistoryViewDeps, HistoryViewHost } from "./historyView";

export interface ClearSensitiveDataDeps {
  chats: HistoryViewDeps["chats"];
  ui: HistoryViewHost["ui"];
  withProgress<T>(task: () => Promise<T>): PromiseLike<T>;
}

const confirmLabel = "Borrar";

/**
 * Borra al momento el mapeo de secretos de un chat tras confirmarlo (ADR-005, RNF-13).
 * El chat y su historial se conservan; si el chat ya no existe, su mapeo ya se borró con él.
 */
export async function runClearSensitiveData(deps: ClearSensitiveDataDeps, chatId: string): Promise<void> {
  const chat = deps.chats.listChats().find(({ id }) => id === chatId);
  if (!chat) return;

  const answer = await deps.ui.showWarningMessage(
    `¿Borrar los datos sensibles guardados de «${chat.title}»?`,
    {
      modal: true,
      detail: "Los datos sensibles de este chat ya no se podrán mostrar con su valor real. "
        + "El chat y su historial se conservan. Esta acción no se puede deshacer.",
    },
    confirmLabel,
  );
  if (answer !== confirmLabel) return;

  try {
    await deps.withProgress(() => deps.chats.clearMapping(chat.id));
  } catch {
    // El error no se muestra ni se registra: podría contener datos sensibles (RNF-01).
    void deps.ui.showErrorMessage("No se pudieron borrar los datos sensibles guardados. Inténtalo de nuevo.");
    return;
  }
  void deps.ui.showInformationMessage("Se han borrado los datos sensibles guardados de este chat.");
}
