import { describe, expect, it } from "vitest";
import type { RequestHistoryEntry } from "../persistence/requestHistory";
import { describeFilter, filterOptions } from "./historyFilter";

function entry(id: string, providerId: string, model: string): RequestHistoryEntry {
  return { id, chatId: "chat-1", sentAt: 1000, pair: { providerId, model }, tokens: { input: 1, output: 1, total: 2 }, detections: [] };
}

const catalog = [{ id: "openai", name: "OpenAI" }, { id: "groq", name: "Groq" }, { id: "gemini", name: "Gemini" }];

describe("opciones de los filtros del historial (HU11-T04)", () => {
  it("salen de las peticiones del historial, sin repetir, con el nombre del catálogo y en orden alfabético", () => {
    const entries = [
      entry("envio-4", "openai", "gpt-4.1-mini"),
      entry("envio-3", "groq", "openai/gpt-oss-20b"),
      entry("envio-2", "openai", "gpt-4.1"),
      entry("envio-1", "openai", "gpt-4.1-mini"),
    ];

    expect(filterOptions(entries, catalog)).toEqual({
      providers: [{ id: "groq", name: "Groq" }, { id: "openai", name: "OpenAI" }],
      models: [
        { providerId: "openai", providerName: "OpenAI", model: "gpt-4.1" },
        { providerId: "openai", providerName: "OpenAI", model: "gpt-4.1-mini" },
        { providerId: "groq", providerName: "Groq", model: "openai/gpt-oss-20b" },
      ],
    });
  });

  it("un proveedor que ya no está en el catálogo aparece con su identificador", () => {
    expect(filterOptions([entry("envio-1", "retirado", "modelo-x")], catalog)).toEqual({
      providers: [{ id: "retirado", name: "retirado" }],
      models: [{ providerId: "retirado", providerName: "retirado", model: "modelo-x" }],
    });
  });

  it("el mismo modelo en dos proveedores son dos opciones", () => {
    const { models } = filterOptions([entry("envio-2", "groq", "llama"), entry("envio-1", "openai", "llama")], catalog);

    expect(models).toEqual([
      { providerId: "groq", providerName: "Groq", model: "llama" },
      { providerId: "openai", providerName: "OpenAI", model: "llama" },
    ]);
  });

  it("sin peticiones, no hay opciones", () => {
    expect(filterOptions([], catalog)).toEqual({ providers: [], models: [] });
  });
});

describe("texto de los filtros activos (HU11-T04)", () => {
  it.each([
    ["el proveedor", { providerId: "openai" }, "Filtrado por: proveedor OpenAI"],
    ["el modelo", { model: "gpt-4.1-mini" }, "Filtrado por: modelo gpt-4.1-mini"],
    ["el filtro con datos sensibles", { hasDetections: true }, "Filtrado por: con datos sensibles"],
    ["el filtro sin datos sensibles", { hasDetections: false }, "Filtrado por: sin datos sensibles"],
    ["los tres", { providerId: "openai", model: "gpt-4.1-mini", hasDetections: true }, "Filtrado por: proveedor OpenAI · modelo gpt-4.1-mini · con datos sensibles"],
    ["un proveedor fuera del catálogo", { providerId: "retirado" }, "Filtrado por: proveedor retirado"],
  ])("con %s, nombra solo los filtros activos", (_case, filter, text) => {
    expect(describeFilter(filter, catalog)).toBe(text);
  });

  it("sin filtros activos, no hay texto", () => {
    expect(describeFilter({}, catalog)).toBeUndefined();
  });
});
