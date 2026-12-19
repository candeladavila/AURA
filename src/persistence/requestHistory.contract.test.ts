import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { ChatStore, type MaskedText } from "./chatStore";
import type { RequestHistoryEntry, RequestHistoryStore } from "./requestHistory";

const firstFixture: RequestHistoryEntry = {
  id: "envio-a",
  chatId: "chat-1",
  sentAt: 1000,
  pair: { providerId: "openai", model: "gpt-4.1-mini" },
  tokens: { input: 20, output: 5, total: 25 },
  detections: [{ type: "known-secret", count: 2 }],
};
const secondFixture: RequestHistoryEntry = {
  ...firstFixture,
  id: "envio-b",
  sentAt: 2000,
  tokens: { input: null, output: null, total: null },
  detections: [],
};
const thirdFixture: RequestHistoryEntry = {
  ...firstFixture,
  id: "envio-c",
  chatId: "chat-2",
  sentAt: 2000,
  pair: { providerId: "groq", model: "openai/gpt-oss-20b", level: 1 },
};

describe("contrato del historial local de peticiones (HU11-T01)", () => {
  let store: RequestHistoryStore;
  let database: ChatStore | undefined;
  let directory: string;
  let first: RequestHistoryEntry;
  let second: RequestHistoryEntry;
  let third: RequestHistoryEntry;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "aura-request-history-"));
    database = await ChatStore.open(join(directory, "aura.sqlite"));
    store = database.requestHistory;
    const chat = await database.createChat({ title: "Primer chat" as MaskedText });
    const other = await database.createChat({ title: "Segundo chat" as MaskedText });
    first = { ...firstFixture, chatId: chat.id };
    second = { ...secondFixture, chatId: chat.id };
    third = { ...thirdFixture, chatId: other.id };
    await store.save(third);
    await store.save(first);
    await store.save(second);
  });

  afterEach(async () => {
    try {
      await database?.close();
    } finally {
      database = undefined;
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("ordena por fecha descendente y resuelve empates por identificador", async () => {
    await expect(store.list()).resolves.toEqual([second, third, first]);
  });

  it("combina filtros exactos por proveedor, modelo y presencia de detecciones", async () => {
    await expect(store.list({ providerId: "openai" })).resolves.toEqual([second, first]);
    await expect(store.list({ model: third.pair.model })).resolves.toEqual([third]);
    await expect(store.list({ hasDetections: false })).resolves.toEqual([second]);
    await expect(store.list({
      providerId: "openai", model: first.pair.model, hasDetections: true,
    })).resolves.toEqual([first]);
    await expect(store.list({ providerId: "groq", hasDetections: false })).resolves.toEqual([]);
  });

  it("actualiza el mismo envío sin duplicarlo y conserva cero como dato conocido", async () => {
    const updated = { ...second, tokens: { input: 0, output: null, total: null } };
    await store.save(updated);
    await expect(store.list()).resolves.toEqual([updated, third, first]);
  });

  it("borra todas las entradas locales de distintos chats y permite repetir el borrado", async () => {
    await store.deleteAll();
    await store.deleteAll();
    await expect(store.list()).resolves.toEqual([]);
  });

  it("limita el modelo a identificadores y metadatos estructurados", () => {
    expectTypeOf<keyof RequestHistoryEntry>().toEqualTypeOf<"id" | "chatId" | "sentAt" | "pair" | "tokens" | "detections">();
    expectTypeOf<keyof RequestHistoryEntry["pair"]>().toEqualTypeOf<"providerId" | "model" | "level">();
    expectTypeOf<keyof RequestHistoryEntry["tokens"]>().toEqualTypeOf<"input" | "output" | "total">();
    expectTypeOf<keyof RequestHistoryEntry["detections"][number]>().toEqualTypeOf<"type" | "count">();
  });

  it("descarta campos adicionales y tipos ajenos al catálogo antes de guardar en SQLite", async () => {
    const secret = "valor-sensible-sintetico";
    const unexpected = { type: secret, count: 1 } as unknown as RequestHistoryEntry["detections"][number];
    const allowed = { type: "known-secret" as const, count: 2, original: secret, marker: "<SECRET_1>" };
    await store.save({ ...first, detections: [unexpected, allowed] });
    const entries = await store.list();
    expect(entries.find(({ id }) => id === first.id)?.detections).toStrictEqual([{ type: "known-secret", count: 2 }]);
  });

  it("descarta recuentos inválidos antes de guardar en SQLite", async () => {
    const invalid = { type: "known-secret", count: "valor-sensible-sintetico" } as unknown as RequestHistoryEntry["detections"][number];
    await store.save({ ...first, detections: [invalid, { type: "known-secret", count: -1 }, ...first.detections] });
    expect((await store.list()).find(({ id }) => id === first.id)?.detections).toStrictEqual(first.detections);
  });
});
