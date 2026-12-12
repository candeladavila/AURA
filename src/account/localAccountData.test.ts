import { describe, expect, it, vi } from "vitest";
import { deleteLocalAccountData, type LocalAccountData } from "./localAccountData";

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
