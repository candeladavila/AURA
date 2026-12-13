import { describe, expect, it, vi } from "vitest";
import { deleteLocalAccountData, pendingLocalDeletion, type LocalAccountData } from "./localAccountData";

function localData(chatIds: string[]) {
  const remaining = new Set(chatIds);
  const data = {
    chats: {
      listChats: vi.fn(() => [...remaining].map((id) => ({ id }))),
      deleteChat: vi.fn(async (id: string) => {
        remaining.delete(id);
      }),
    },
    history: { deleteAll: vi.fn(async () => undefined) },
  };
  return { data, remaining };
}

describe("borrado de los datos locales de la cuenta (HU06-T05)", () => {
  it("borra todos los chats, con sus mapeos de secretos, y todo el historial de peticiones", async () => {
    const { data, remaining } = localData(["chat-1", "chat-2"]);

    await deleteLocalAccountData(data as unknown as LocalAccountData);

    expect(data.chats.deleteChat).toHaveBeenCalledWith("chat-1");
    expect(data.chats.deleteChat).toHaveBeenCalledWith("chat-2");
    expect(remaining.size).toBe(0);
    expect(data.history.deleteAll).toHaveBeenCalledOnce();
  });

  it("si no se puede borrar un chat, falla con un error fijo sin el detalle original", async () => {
    const { data } = localData(["chat-1"]);
    data.chats.deleteChat.mockRejectedValueOnce(new Error("No se pudo borrar el mapeo del chat. sk-inventada-0000"));

    const error = await deleteLocalAccountData(data as unknown as LocalAccountData).catch((reason: unknown) => reason);

    expect(error).toEqual(new Error("No se pudieron borrar los datos guardados en este equipo."));
  });

  it("si no se puede borrar el historial, falla con el mismo error fijo", async () => {
    const { data } = localData([]);
    data.history.deleteAll.mockRejectedValueOnce(new Error("SQLITE_BUSY"));

    await expect(deleteLocalAccountData(data as unknown as LocalAccountData)).rejects.toThrow(
      "No se pudieron borrar los datos guardados en este equipo.",
    );
  });
});

describe("borrado local pendiente (HU06-T05, revisión de la #204)", () => {
  /** `globalState` de VS Code en memoria: guardar `undefined` borra la clave. */
  function globalState() {
    const values = new Map<string, unknown>();
    return {
      values,
      get: (key: string) => values.get(key),
      update: async (key: string, value: unknown) => {
        if (value === undefined) values.delete(key);
        else values.set(key, value);
      },
    };
  }

  it("se guarda en globalState, fuera del llavero, hasta que se quita, y sobrevive a una nueva instancia", async () => {
    const state = globalState();
    expect(await pendingLocalDeletion(state).isPending()).toBe(false);

    await pendingLocalDeletion(state).mark();
    expect(await pendingLocalDeletion(state).isPending()).toBe(true);

    await pendingLocalDeletion(state).clear();
    expect(await pendingLocalDeletion(state).isPending()).toBe(false);
    expect(state.values.size).toBe(0);
  });
});
