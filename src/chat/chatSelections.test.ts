import type { Memento } from "vscode";
import { describe, expect, it, vi } from "vitest";
import { ChatSelections, deleteChat } from "./chatSelections";

const openai = { providerId: "openai", model: "gpt-4.1" };
const anthropic = { providerId: "anthropic", model: "claude-sonnet-5" };

function memoryState() {
  const values = new Map<string, unknown>();
  const state = {
    get<T>(key: string, fallback?: T): T | undefined {
      return (values.get(key) as T | undefined) ?? fallback;
    },
    update: vi.fn(async (key: string, value: unknown) => { values.set(key, structuredClone(value)); }),
  } as Pick<Memento, "get" | "update">;
  return { state, values };
}

describe("pareja recordada por chat", () => {
  it("guarda la pareja de cada chat y la devuelve al volver a leerla", async () => {
    const { state } = memoryState();
    await new ChatSelections(state).remember("chat-1", openai);
    await new ChatSelections(state).remember("chat-2", anthropic);

    const reopened = new ChatSelections(state);
    expect(reopened.get("chat-1")).toEqual(openai);
    expect(reopened.get("chat-2")).toEqual(anthropic);
  });

  it("sustituye la pareja de un chat al elegir otra", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", openai);
    await selections.remember("chat-1", anthropic);

    expect(selections.get("chat-1")).toEqual(anthropic);
  });

  it("guarda solo el proveedor y el modelo", async () => {
    const { state, values } = memoryState();
    const pair = { ...openai, providerName: "OpenAI", apiKey: "sk-test-FAKE-000000000000a1b2" };

    await new ChatSelections(state).remember("chat-1", pair);

    expect(JSON.stringify([...values])).not.toContain("sk-test-FAKE");
    expect(new ChatSelections(state).get("chat-1")).toStrictEqual(openai);
  });

  it("forgetChat borra la pareja de ese chat y no la de los demás", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", openai);
    await selections.remember("chat-2", anthropic);

    await selections.forgetChat("chat-1");

    expect(selections.get("chat-1")).toBeUndefined();
    expect(selections.get("chat-2")).toEqual(anthropic);
  });

  it("ignora lo guardado si no tiene la forma de una pareja", async () => {
    const { state, values } = memoryState();
    values.set("aura.chat.selections", { "chat-1": { providerId: 1, model: null }, "chat-2": anthropic });

    const selections = new ChatSelections(state);
    expect(selections.get("chat-1")).toBeUndefined();
    expect(selections.get("chat-2")).toEqual(anthropic);
  });
});

describe("borrar un chat", () => {
  it("borra el chat y después su pareja guardada", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", openai);
    const history = { deleteChat: vi.fn(async (_chatId: string) => undefined) };

    await deleteChat(history, selections, "chat-1");

    expect(history.deleteChat).toHaveBeenCalledExactlyOnceWith("chat-1");
    expect(selections.get("chat-1")).toBeUndefined();
  });

  it("si no se puede borrar el chat, conserva su pareja", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", openai);
    const history = { deleteChat: vi.fn(async (_chatId: string) => { throw new Error("fallo al borrar"); }) };

    await expect(deleteChat(history, selections, "chat-1")).rejects.toThrow("fallo al borrar");
    expect(selections.get("chat-1")).toEqual(openai);
  });
});

describe("pareja inicial de un chat", () => {
  const options = [
    { ...openai, providerName: "OpenAI", available: true },
    { ...anthropic, providerName: "Anthropic", available: true },
    { providerId: "gemini", model: "gemini-pro", providerName: "Gemini", available: false, reason: "clave inválida, revísala en Proveedores" },
  ];

  it("empieza con la pareja guardada del chat si sigue disponible", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", anthropic);
    await selections.remember("chat-2", openai);

    expect(selections.initialPair("chat-1", options)).toEqual(anthropic);
  });

  it("en un chat nuevo empieza con la última pareja usada en cualquier chat", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", openai);
    await selections.remember("chat-2", anthropic);

    expect(selections.initialPair("chat-nuevo", options)).toEqual(anthropic);
  });

  it("si la pareja del chat ya no está disponible, usa la última usada", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", { providerId: "gemini", model: "gemini-pro" });
    await selections.remember("chat-2", openai);

    expect(selections.initialPair("chat-1", options)).toEqual(openai);
  });

  it("si ninguna pareja guardada está disponible, usa la primera disponible", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", { providerId: "gemini", model: "gemini-pro" });

    expect(selections.initialPair("chat-1", options)).toEqual(openai);
  });

  it("sin parejas disponibles no empieza con ninguna", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", openai);

    expect(selections.initialPair("chat-1", options.slice(2))).toBeUndefined();
    expect(selections.initialPair("chat-1", [])).toBeUndefined();
  });

  it("borrar un chat no borra la última pareja usada", async () => {
    const selections = new ChatSelections(memoryState().state);
    await selections.remember("chat-1", anthropic);

    await selections.forgetChat("chat-1");

    expect(selections.initialPair("chat-nuevo", options)).toEqual(anthropic);
  });
});
