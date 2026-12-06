import { describe, expect, it } from "vitest";
import type { ProviderView } from "../providers/providersService";
import { listPairOptions } from "./availablePairs";

const endpoints = {
  openai: "https://proveedor.invalid/openai",
  anthropic: "https://proveedor.invalid/anthropic",
};

function provider(overrides: Partial<ProviderView> & Pick<ProviderView, "id" | "name">): ProviderView {
  return { models: ["modelo-a", "modelo-b"], status: "valid", maskedApiKey: "••••••••a1b2", ...overrides };
}

describe("parejas que ofrece el selector", () => {
  it("ofrece una pareja por cada modelo elegido de cada proveedor configurado", () => {
    const options = listPairOptions([provider({ id: "openai", name: "OpenAI" })], endpoints);

    expect(options).toEqual([
      { providerId: "openai", providerName: "OpenAI", model: "modelo-a", available: true },
      { providerId: "openai", providerName: "OpenAI", model: "modelo-b", available: true },
    ]);
  });

  it("deja elegir con normalidad un proveedor sin comprobar", () => {
    const options = listPairOptions([provider({ id: "openai", name: "OpenAI", status: "unchecked", models: ["modelo-a"] })], endpoints);

    expect(options).toEqual([{ providerId: "openai", providerName: "OpenAI", model: "modelo-a", available: true }]);
  });

  it("muestra los modelos de un proveedor con la clave inválida como no disponibles, con su motivo", () => {
    const options = listPairOptions([provider({ id: "anthropic", name: "Anthropic", status: "invalid", models: ["modelo-c"] })], endpoints);

    expect(options).toEqual([{
      providerId: "anthropic", providerName: "Anthropic", model: "modelo-c",
      available: false, reason: "clave inválida, revísala en Proveedores",
    }]);
  });

  it("no ofrece un proveedor sin clave guardada", () => {
    const { maskedApiKey: _omitted, ...withoutKey } = provider({ id: "openai", name: "OpenAI" });
    const anthropic = provider({ id: "anthropic", name: "Anthropic", models: ["modelo-c"] });

    expect(listPairOptions([withoutKey, anthropic], endpoints).map(({ providerId }) => providerId)).toEqual(["anthropic"]);
  });

  it("no ofrece un proveedor sin dirección de chat", () => {
    const options = listPairOptions([provider({ id: "groq", name: "Groq" }), provider({ id: "openai", name: "OpenAI", models: ["modelo-a"] })], endpoints);

    expect(options.map(({ providerId }) => providerId)).toEqual(["openai"]);
  });

  it("ofrece un proveedor en cuanto tiene dirección de chat, sin más cambios", () => {
    const groq = provider({ id: "groq", name: "Groq", models: ["modelo-g"] });

    expect(listPairOptions([groq], { ...endpoints, groq: "https://proveedor.invalid/groq" })).toEqual([
      { providerId: "groq", providerName: "Groq", model: "modelo-g", available: true },
    ]);
  });

  it("no confunde con una dirección de chat las propiedades heredadas de un objeto", () => {
    const options = listPairOptions([provider({ id: "constructor", name: "Raro" }), provider({ id: "openai", name: "OpenAI", models: ["modelo-a"] })], endpoints);

    expect(options.map(({ providerId }) => providerId)).toEqual(["openai"]);
  });

  it("mantiene el orden de los proveedores y de sus modelos", () => {
    const options = listPairOptions([
      provider({ id: "anthropic", name: "Anthropic", models: ["modelo-c"] }),
      provider({ id: "openai", name: "OpenAI", models: ["modelo-a"] }),
    ], endpoints);

    expect(options.map(({ providerId, model }) => `${providerId}/${model}`)).toEqual(["anthropic/modelo-c", "openai/modelo-a"]);
  });

  it("no incluye la clave, ni siquiera enmascarada", () => {
    const options = listPairOptions([provider({ id: "openai", name: "OpenAI" })], endpoints);

    expect(options).toHaveLength(2);
    expect(JSON.stringify(options)).not.toContain("a1b2");
  });
});
