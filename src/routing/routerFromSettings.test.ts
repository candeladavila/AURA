import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import type { ModelPair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import { createRouterFromSettings } from "./routerFromSettings";

const gpt41: ModelPair = { providerId: "openai", model: "gpt-4.1" };
const gpt41mini: ModelPair = { providerId: "openai", model: "gpt-4.1-mini" };
const available = [gpt41, gpt41mini];
const masked = (text: string) => text as MaskedText;

function settings(values: { experimental?: unknown; localModel?: unknown }) {
  return (key: "experimental" | "localModel") => values[key];
}

function ollamaAnswering(probabilities: Record<string, number>) {
  return vi.fn<typeof globalThis.fetch>(async () =>
    new Response(JSON.stringify({ answers: { categoria: { type: "choice", probabilities } } }), { status: 200 }));
}

describe("enrutador con los ajustes de VS Code (HU12-T02)", () => {
  it("declara los ajustes desactivados por defecto", async () => {
    const manifest = JSON.parse(await readFile("package.json", "utf8")) as {
      contributes: { configuration: { properties: Record<string, { type: string; default: unknown }> } };
    };
    const properties = manifest.contributes.configuration.properties;

    expect(properties["aura.routing.experimental"]).toMatchObject({ type: "boolean", default: false });
    expect(properties["aura.routing.localModel"]).toMatchObject({ type: "string", default: "" });
  });

  it("sin el ajuste experimental no decide ni consulta al LLM local", async () => {
    const fetch = ollamaAnswering({ explicacion: 0.99 });
    const router = createRouterFromSettings({ read: settings({ localModel: "nimble" }), fetch });

    expect(await router(masked("Explica qué es una promesa"), available)).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("con el ajuste experimental decide con las reglas del nivel 0", async () => {
    const router = createRouterFromSettings({ read: settings({ experimental: true }) });

    expect(await router(masked("Explica qué es una promesa"), available)).toEqual({ ...gpt41mini, level: 0 });
  });

  it("si las reglas se abstienen y hay un modelo local configurado, decide el nivel 2", async () => {
    const fetch = ollamaAnswering({ depuracion: 0.97, abstencion: 0.03 });
    const router = createRouterFromSettings({ read: settings({ experimental: true, localModel: "nimble" }), fetch });

    expect(await router(masked("El servidor devuelve 500"), available)).toEqual({ ...gpt41, level: 2 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("sin modelo local configurado no consulta a Ollama y usa la pareja manual", async () => {
    const fetch = ollamaAnswering({ depuracion: 0.97 });
    const router = createRouterFromSettings({ read: settings({ experimental: true, localModel: " " }), fetch });

    expect(await router(masked("El servidor devuelve 500"), available)).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("solo acepta el valor true como activación del ajuste experimental", async () => {
    const router = createRouterFromSettings({ read: settings({ experimental: "true" }) });

    expect(await router(masked("Explica qué es una promesa"), available)).toBeUndefined();
  });
});

describe("nivel 1 en la cadena (#122)", () => {
  it("si las reglas se abstienen, consulta el nivel 1 antes que el LLM local", async () => {
    const fetch = ollamaAnswering({ pruebas: 0.99 });
    const level1 = vi.fn(async () => "depuracion" as const);
    const router = createRouterFromSettings({ read: settings({ experimental: true, localModel: "nimble" }), fetch, level1 });

    expect(await router(masked("El servidor devuelve 500"), available)).toEqual({ ...gpt41, level: 1 });
    expect(level1).toHaveBeenCalledWith(masked("El servidor devuelve 500"));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("si decide el nivel 0, no consulta el nivel 1", async () => {
    const level1 = vi.fn(async () => "depuracion" as const);
    const router = createRouterFromSettings({ read: settings({ experimental: true }), level1 });

    expect(await router(masked("Explica qué es una promesa"), available)).toEqual({ ...gpt41mini, level: 0 });
    expect(level1).not.toHaveBeenCalled();
  });

  it("si el nivel 1 se abstiene, sigue con el LLM local", async () => {
    const fetch = ollamaAnswering({ depuracion: 0.97 });
    const router = createRouterFromSettings({ read: settings({ experimental: true, localModel: "nimble" }), fetch, level1: async () => undefined });

    expect(await router(masked("El servidor devuelve 500"), available)).toEqual({ ...gpt41, level: 2 });
  });

  it("sin el ajuste experimental no consulta el nivel 1, así que no descarga el modelo", async () => {
    const level1 = vi.fn(async () => "depuracion" as const);
    const router = createRouterFromSettings({ read: settings({}), level1 });

    expect(await router(masked("El servidor devuelve 500"), available)).toBeUndefined();
    expect(level1).not.toHaveBeenCalled();
  });
});
