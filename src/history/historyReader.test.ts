import { describe, expect, it, vi } from "vitest";
import type { RequestHistoryEntry } from "../persistence/requestHistory";
import { readerFor } from "./historyReader";

const newer: RequestHistoryEntry = {
  id: "envio-2", chatId: "chat-1", sentAt: 2000,
  pair: { providerId: "openai", model: "gpt-4.1-mini" },
  tokens: { input: 20, output: 5, total: 25 },
  detections: [],
};
const older: RequestHistoryEntry = { ...newer, id: "envio-1", sentAt: 1000 };

describe("punto único de lectura del historial (HU11-T03)", () => {
  it("pide al almacén todo el historial, sin filtros, y lo devuelve en su orden", async () => {
    const store = { list: vi.fn(async () => [newer, older]) };

    const read = readerFor(store);

    await expect(read()).resolves.toEqual([newer, older]);
    expect(store.list).toHaveBeenCalledExactlyOnceWith();
  });

  it("pasa el filtro tal cual al almacén (HU11-T04)", async () => {
    const store = { list: vi.fn(async () => [newer]) };
    const filter = { providerId: "openai", model: "gpt-4.1-mini", hasDetections: false };

    const read = readerFor(store);

    await expect(read(filter)).resolves.toEqual([newer]);
    expect(store.list).toHaveBeenCalledExactlyOnceWith(filter);
  });
});
