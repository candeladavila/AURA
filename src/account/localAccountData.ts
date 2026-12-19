import type { ChatHistory } from "../chat/chatHistory";
import type { RequestHistoryStore } from "../persistence/requestHistory";
import type * as vscode from "vscode";

/** Datos de la cuenta guardados en el equipo que se borran con la baja (HU06-T05). */
export interface LocalAccountData {
  /** Chats de SQLite. Borrar un chat borra antes su mapeo de secretos de SecretStorage (RNF-13). */
  chats: Pick<ChatHistory, "listChats" | "deleteChat">;
  /** Historial de peticiones de HU11, con el borrado de su contrato (HU11-T01). */
  history: Pick<RequestHistoryStore, "deleteAll">;
  clearPendingIncidents?: () => Promise<void>;
}

/** Datos locales de la cuenta sobre el historial de SQLite: sus chats y su historial de peticiones (HU11-T02). */
export function localAccountDataOf(history: Pick<ChatHistory, "listChats" | "deleteChat" | "deleteAllRequests">): LocalAccountData {
  return { chats: history, history: { deleteAll: () => history.deleteAllRequests() } };
}

const FAILED = "No se pudieron borrar los datos guardados en este equipo.";

/**
 * Borra todos los chats, con sus mapeos de secretos, y todo el historial de peticiones. Si algo falla, lanza un
 * error fijo: el original podría incluir datos sensibles (RNF-01). Repetirlo es seguro.
 */
export async function deleteLocalAccountData({ chats, history, clearPendingIncidents }: LocalAccountData): Promise<void> {
  try {
    for (const { id } of chats.listChats()) await chats.deleteChat(id);
    await history.deleteAll();
    await clearPendingIncidents?.();
  } catch {
    throw new Error(FAILED);
  }
}

/** Borrado local que queda por terminar tras una baja confirmada por el backend (HU06-T05). */
export interface PendingLocalDeletion {
  isPending(): Promise<boolean>;
  mark(): Promise<void>;
  clear(): Promise<void>;
}

const PENDING_KEY = "aura.pendingLocalDeletion";

/** `globalState` de VS Code: lo que el borrado pendiente necesita de él. */
export type StateLike = Pick<vscode.Memento, "get" | "update">;

/** Guarda la marca en `globalState`, fuera del llavero: así sobrevive a un fallo de SecretStorage y a cerrar VS Code. */
export function pendingLocalDeletion(state: StateLike): PendingLocalDeletion {
  return {
    isPending: async () => state.get(PENDING_KEY) === true,
    mark: async () => { await state.update(PENDING_KEY, true); },
    clear: async () => { await state.update(PENDING_KEY, undefined); },
  };
}
