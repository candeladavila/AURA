import { describe, expect, it } from "vitest";
import type { ModelPair } from "../chat/pairChooser";
import { ProvidersService } from "../providers/providersService";
import { choosePairFor, MODEL_PROFILES } from "./pairPolicy";

const pair = (providerId: string, model: string): ModelPair => ({ providerId, model });
const gpt41 = pair("openai", "gpt-4.1");
const gpt41mini = pair("openai", "gpt-4.1-mini");
const sonnet = pair("anthropic", "claude-sonnet-5");
const haiku = pair("anthropic", "claude-haiku-4-5-20251001");
const oss120 = pair("groq", "openai/gpt-oss-120b");

describe("política de selección de pareja (HU12-T02, RF-08)", () => {
  it.each(["depuracion", "implementacion"] as const)("para %s elige el modelo de gama alta más barato disponible", (category) => {
    expect(choosePairFor(category, [gpt41, gpt41mini, sonnet, haiku, oss120])).toEqual(oss120);
    expect(choosePairFor(category, [sonnet, gpt41mini, gpt41])).toEqual(gpt41);
  });

  it.each(["pruebas", "explicacion"] as const)("para %s elige el modelo de gama económica más barato disponible", (category) => {
    expect(choosePairFor(category, [gpt41, haiku, gpt41mini, oss120])).toEqual(gpt41mini);
  });

  it("no cambia de gama: si no hay ninguna pareja de la gama necesaria, no elige", () => {
    expect(choosePairFor("depuracion", [gpt41mini, haiku])).toBeUndefined();
    expect(choosePairFor("explicacion", [gpt41, sonnet])).toBeUndefined();
  });

  it("ignora las parejas que no están en la tabla", () => {
    expect(choosePairFor("explicacion", [pair("simulado", "modelo"), haiku])).toEqual(haiku);
    expect(choosePairFor("explicacion", [pair("simulado", "modelo")])).toBeUndefined();
  });

  it("devuelve solo el proveedor y el modelo", () => {
    expect(choosePairFor("explicacion", [haiku])).toStrictEqual(haiku);
  });

  it("la tabla cubre cada modelo del catálogo, con un modelo de cada gama por proveedor", async () => {
    const service = new ProvidersService(
      { get: <T>(_key: string, fallback?: T) => fallback, update: async () => undefined },
      { saveApiKey: async () => undefined, getApiKey: async () => undefined, deleteApiKey: async () => undefined, getMaskedApiKey: async () => undefined },
      async () => ({ ok: true }),
    );
    const catalog = (await service.listCatalog()).flatMap(({ id, models }) => models.map((model) => `${id}/${model}`));

    expect(MODEL_PROFILES.map(({ providerId, model }) => `${providerId}/${model}`).sort()).toEqual([...catalog].sort());
    for (const providerId of new Set(MODEL_PROFILES.map((profile) => profile.providerId))) {
      expect(MODEL_PROFILES.filter((profile) => profile.providerId === providerId).map(({ tier }) => tier).sort())
        .toEqual(["alta", "economica"]);
    }
  });
});
