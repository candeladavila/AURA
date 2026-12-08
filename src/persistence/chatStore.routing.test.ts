import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import initSqlJs from "sql.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChatStore, type MaskedText } from "./chatStore";

// HU12-T02: el historial registra la pareja con la que se envió cada petición y el nivel del enrutador que
// la eligió (diseño de HU07, «Modo automático», y RF-15).

const masked = (text: string) => text as MaskedText;

describe("ChatStore: pareja y nivel de cada envío (HU12-T02)", () => {
  let dir: string;
  let dbPath: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "aura-chatstore-enrutado-"));
    dbPath = join(dir, "aura.sqlite");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("guarda la pareja y el nivel de una petición, los conserva al reabrir y los sustituye al reintentar", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Enrutado") });
    await store.appendMessage(chat.id, { role: "user", content: masked("Hola"), requestId: "peticion-1" });
    await store.setSentPair(chat.id, "peticion-1", { providerId: "groq", model: "openai/gpt-oss-20b", level: 1 });
    await store.close();

    const reopened = await ChatStore.open(dbPath);
    expect(reopened.getSentPair(chat.id, "peticion-1")).toEqual({ providerId: "groq", model: "openai/gpt-oss-20b", level: 1 });
    await reopened.setSentPair(chat.id, "peticion-1", { providerId: "openai", model: "gpt-4.1" });
    expect(reopened.getSentPair(chat.id, "peticion-1")).toStrictEqual({ providerId: "openai", model: "gpt-4.1" });
    await reopened.close();
  });

  it("no devuelve pareja de una petición que no se ha enviado", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Enrutado") });
    await store.appendMessage(chat.id, { role: "user", content: masked("Hola"), requestId: "peticion-1" });

    expect(store.getSentPair(chat.id, "peticion-1")).toBeUndefined();
    expect(store.getSentPair(chat.id, "otra")).toBeUndefined();
    await store.close();
  });

  it("añade las columnas a una base de datos creada antes de HU12-T02 sin perder sus mensajes", async () => {
    const SQL = await initSqlJs();
    const old = new SQL.Database();
    old.exec(`
      CREATE TABLE chats (id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at INTEGER NOT NULL, last_activity_at INTEGER NOT NULL);
      CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL, request_id TEXT,
        optimized_content TEXT, optimized INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO chats VALUES ('chat-1', 'Antiguo', 1, 1);
      INSERT INTO messages (chat_id, role, content, created_at, request_id) VALUES ('chat-1', 'user', 'Hola', 1, 'peticion-1');
    `);
    await writeFile(dbPath, old.export());
    old.close();

    const store = await ChatStore.open(dbPath);
    expect(store.getMessages("chat-1").map(({ content }) => content)).toEqual(["Hola"]);
    expect(store.getSentPair("chat-1", "peticion-1")).toBeUndefined();
    await store.setSentPair("chat-1", "peticion-1", { providerId: "openai", model: "gpt-4.1", level: 0 });
    expect(store.getSentPair("chat-1", "peticion-1")).toEqual({ providerId: "openai", model: "gpt-4.1", level: 0 });
    await store.close();
  });
});
