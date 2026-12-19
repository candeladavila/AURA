import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChatStore, type MaskedText } from "./chatStore";

const masked = (text: string) => text as MaskedText;

// Secreto inventado, con el formato de una clave de acceso de AWS.
const FAKE_SECRET = "AKIAFAKEFAKEFAKE1234";
// Sustituye al módulo de enmascarado (#8) mientras no exista.
const maskStub = (prompt: string) => masked(prompt.replaceAll(FAKE_SECRET, "<SECRET_1>"));

describe("ChatStore", () => {
  let dir: string;
  let dbPath: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "aura-chatstore-"));
    dbPath = join(dir, "aura.sqlite");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("recovers a chat and its messages in order after reopening", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Refactor login") });
    await store.appendMessage(chat.id, { role: "user", content: masked("¿Cómo valido un JWT?") });
    await store.appendMessage(chat.id, { role: "assistant", content: masked("Verifica la firma y la caducidad.") });
    await store.close();

    const reopened = await ChatStore.open(dbPath);
    expect(reopened.listChats().map((c) => c.title)).toEqual(["Refactor login"]);
    expect(reopened.getMessages(chat.id).map((m) => [m.role, m.content])).toEqual([
      ["user", "¿Cómo valido un JWT?"],
      ["assistant", "Verifica la firma y la caducidad."],
    ]);
    await reopened.close();
  });

  it("keeps the optimized prompt of a user message after reopening, and replaces it on retry", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Optimización") });
    await store.appendMessage(chat.id, { role: "user", content: masked("Hola\n\n\nadiós"), requestId: "peticion-1" });
    await store.setOptimization(chat.id, "peticion-1", masked("Hola\n\nadiós"));
    await store.close();

    const reopened = await ChatStore.open(dbPath);
    expect(reopened.getMessages(chat.id).map((m) => [m.content, m.optimizedContent])).toEqual([
      ["Hola\n\n\nadiós", "Hola\n\nadiós"],
    ]);
    await reopened.setOptimization(chat.id, "peticion-1", undefined);
    expect(reopened.getMessages(chat.id)[0]?.optimizedContent).toBeUndefined();
    await reopened.close();
  });

  it("lists the most recently active chat first", async () => {
    let now = 1_000;
    const store = await ChatStore.open(dbPath, { now: () => now });
    const older = await store.createChat({ title: masked("Older") });
    now = 2_000;
    await store.createChat({ title: masked("Newer") });
    now = 3_000;
    await store.appendMessage(older.id, { role: "user", content: masked("Sigo con esto") });
    await store.close();

    const reopened = await ChatStore.open(dbPath);
    const chats = reopened.listChats();
    expect(chats.map((c) => c.title)).toEqual(["Older", "Newer"]);
    expect(chats[0].lastActivityAt).toEqual(new Date(3_000));
    await reopened.close();
  });

  it("keeps every write on disk even if the extension stops without closing the store", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Sin cerrar") });
    await store.appendMessage(chat.id, { role: "user", content: masked("Hola") });

    const afterCrash = await ChatStore.open(dbPath);
    expect(afterCrash.getMessages(chat.id).map((m) => m.content)).toEqual(["Hola"]);
    await afterCrash.close();
    await store.close();
  });

  it("deletes a chat together with its messages", async () => {
    const store = await ChatStore.open(dbPath);
    const kept = await store.createChat({ title: masked("Se queda") });
    const removed = await store.createChat({ title: masked("Se borra") });
    await store.appendMessage(removed.id, { role: "user", content: masked("Mensaje del chat borrado") });
    await store.deleteChat(removed.id);
    await store.close();

    const reopened = await ChatStore.open(dbPath);
    expect(reopened.listChats().map((c) => c.id)).toEqual([kept.id]);
    expect(reopened.getMessages(removed.id)).toEqual([]);
    await reopened.close();
    expect((await readFile(dbPath)).includes("Mensaje del chat borrado")).toBe(false);
  });

  it("stores prompts masked, so a secret never reaches the database file", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Despliegue") });
    await store.appendMessage(chat.id, {
      role: "user",
      content: maskStub(`¿Por qué falla el deploy con la clave ${FAKE_SECRET}?`),
    });
    await store.close();

    const fileBytes = await readFile(dbPath);
    expect(fileBytes.includes(FAKE_SECRET)).toBe(false);
    expect(fileBytes.includes("<SECRET_1>")).toBe(true);
  });

  it("only accepts text that has gone through masking", async () => {
    const store = await ChatStore.open(dbPath);
    const chat = await store.createChat({ title: masked("Tipos") });
    // @ts-expect-error: un string sin enmascarar no es MaskedText.
    await store.appendMessage(chat.id, { role: "user", content: "texto sin enmascarar" });
    await store.close();
  });
});
