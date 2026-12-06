import { describe, expect, it } from "vitest";
import { parseSelectorMessage } from "./selectorMessages";

const pair = { providerId: "openai", model: "gpt-4.1" };

describe("mensajes de la webview de la conversación", () => {
  it.each([
    [{ type: "ready" }, { type: "ready" }],
    [{ type: "openProviders" }, { type: "openProviders" }],
    [{ type: "select", ...pair }, { type: "select", ...pair }],
    [{ type: "send", text: "Hola", ...pair }, { type: "send", text: "Hola", ...pair }],
    [{ type: "retry", ...pair }, { type: "retry", ...pair }],
  ])("acepta el mensaje %j", (message, expected) => {
    expect(parseSelectorMessage(message)).toEqual(expected);
  });

  it("devuelve solo los campos de la tabla del diseño", () => {
    expect(parseSelectorMessage({ type: "send", text: "Hola", ...pair, apiKey: "sk-test-FAKE-000000000000a1b2" }))
      .toStrictEqual({ type: "send", text: "Hola", ...pair });
  });

  it("conserva el texto tal cual, sin recortarlo", () => {
    expect(parseSelectorMessage({ type: "send", text: "  Hola\n", ...pair })).toMatchObject({ text: "  Hola\n" });
  });

  it.each([
    ["un valor que no es un objeto", "send"],
    ["null", null],
    ["un tipo desconocido", { type: "delete", ...pair }],
    ["un tipo que no es texto", { type: 1 }],
    ["select sin modelo", { type: "select", providerId: "openai" }],
    ["select con un proveedor vacío", { type: "select", providerId: "", model: "gpt-4.1" }],
    ["send sin pareja", { type: "send", text: "Hola" }],
    ["send con el texto vacío", { type: "send", text: "", ...pair }],
    ["send con solo espacios", { type: "send", text: "  \n ", ...pair }],
    ["send con un texto que no es texto", { type: "send", text: 42, ...pair }],
    ["retry sin pareja", { type: "retry" }],
    ["retry con un modelo que no es texto", { type: "retry", providerId: "openai", model: ["gpt-4.1"] }],
  ])("ignora %s", (_name, message) => {
    expect(parseSelectorMessage(message)).toBeUndefined();
  });
});
