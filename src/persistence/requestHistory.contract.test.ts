import { beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import type { RequestHistoryEntry, RequestHistoryStore } from "./requestHistory";

// Almacén de referencia para HU11-T01. HU11-T02 podrá ejecutar los mismos casos con SQLite.
function referenceStore(): RequestHistoryStore {
  const accounts = new Map<string, Map<string, RequestHistoryEntry>>();
  return {
    async save(accountId, entry) {
      const entries = accounts.get(accountId) ?? new Map<string, RequestHistoryEntry>();
      entries.set(entry.id, entry);
      accounts.set(accountId, entries);
    },
    async list(accountId, filter = {}) {
      const entries = accounts.get(accountId)?.values() ?? [];
      return [...entries].filter(({ pair, detections }) =>
        (filter.providerId === undefined || pair.providerId === filter.providerId)
        && (filter.model === undefined || pair.model === filter.model)
        && (filter.hasDetections === undefined || (detections.length > 0) === filter.hasDetections)
      ).sort((left, right) => right.sentAt - left.sentAt || (left.id < right.id ? -1 : Number(left.id > right.id)));
    },
    async deleteAll(accountId) {
      accounts.delete(accountId);
    },
  };
}

const first: RequestHistoryEntry = {
  id: "envio-a",
  chatId: "chat-1",
  sentAt: 1000,
  pair: { providerId: "openai", model: "gpt-4.1-mini" },
  tokens: { input: 20, output: 5, total: 25 },
  detections: [{ type: "known-secret", count: 2 }],
};
const second: RequestHistoryEntry = {
  ...first,
  id: "envio-b",
  sentAt: 2000,
  tokens: { input: null, output: null, total: null },
  detections: [],
};
const third: RequestHistoryEntry = {
  ...first,
  id: "envio-c",
  chatId: "chat-2",
  sentAt: 2000,
  pair: { providerId: "groq", model: "openai/gpt-oss-20b", level: 1 },
};

function requestHistoryContract(makeStore: () => RequestHistoryStore) {
  describe("contrato del historial local de peticiones (HU11-T01)", () => {
    let store: RequestHistoryStore;

    beforeEach(async () => {
      store = makeStore();
      await store.save("cuenta-a", third);
      await store.save("cuenta-a", first);
      await store.save("cuenta-a", second);
      await store.save("cuenta-b", first);
    });

    it("ordena por fecha descendente y resuelve empates por identificador", async () => {
      await expect(store.list("cuenta-a")).resolves.toEqual([second, third, first]);
      await expect(store.list("cuenta-b")).resolves.toEqual([first]);
    });

    it("combina filtros exactos por proveedor, modelo y presencia de detecciones", async () => {
      await expect(store.list("cuenta-a", { providerId: "openai" })).resolves.toEqual([second, first]);
      await expect(store.list("cuenta-a", { model: third.pair.model })).resolves.toEqual([third]);
      await expect(store.list("cuenta-a", { hasDetections: false })).resolves.toEqual([second]);
      await expect(store.list("cuenta-a", {
        providerId: "openai", model: first.pair.model, hasDetections: true,
      })).resolves.toEqual([first]);
      await expect(store.list("cuenta-a", { providerId: "groq", hasDetections: false })).resolves.toEqual([]);
    });

    it("actualiza el mismo envío sin duplicarlo y conserva cero como dato conocido", async () => {
      const updated = { ...second, tokens: { input: 0, output: null, total: null } };
      await store.save("cuenta-a", updated);
      await expect(store.list("cuenta-a")).resolves.toEqual([updated, third, first]);
    });

    it("borra todos los chats del historial de una cuenta sin afectar a otra", async () => {
      await store.deleteAll("cuenta-a");
      await store.deleteAll("cuenta-a");
      await expect(store.list("cuenta-a")).resolves.toEqual([]);
      await expect(store.list("cuenta-b")).resolves.toEqual([first]);
    });

    it("limita el modelo a identificadores y metadatos estructurados", () => {
      expectTypeOf<keyof RequestHistoryEntry>().toEqualTypeOf<"id" | "chatId" | "sentAt" | "pair" | "tokens" | "detections">();
      expectTypeOf<keyof RequestHistoryEntry["pair"]>().toEqualTypeOf<"providerId" | "model" | "level">();
      expectTypeOf<keyof RequestHistoryEntry["tokens"]>().toEqualTypeOf<"input" | "output" | "total">();
      expectTypeOf<keyof RequestHistoryEntry["detections"][number]>().toEqualTypeOf<"type" | "count">();
    });
  });
}

requestHistoryContract(referenceStore);
