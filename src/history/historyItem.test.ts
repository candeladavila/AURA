import { beforeAll, describe, expect, it } from "vitest";
import type { RequestHistoryEntry } from "../persistence/requestHistory";
import { toHistoryItem } from "./historyItem";

beforeAll(() => {
  // La fecha se muestra en la hora local del equipo; las pruebas la fijan en UTC.
  process.env.TZ = "UTC";
});

const entry: RequestHistoryEntry = {
  id: "envio-1",
  chatId: "chat-1",
  sentAt: Date.UTC(2026, 11, 11, 14, 5),
  pair: { providerId: "openai", model: "gpt-4.1-mini" },
  tokens: { input: 20, output: 5, total: 25 },
  detections: [{ type: "github-token", count: 1 }, { type: "known-secret", count: 1 }],
};
const context = { providerName: "OpenAI", chatTitle: "Revisar el despliegue" };

describe("fila del historial (HU11-T03)", () => {
  it("muestra la fecha, el proveedor, el modelo, los tokens y los datos sensibles de la petición", () => {
    const item = toHistoryItem(entry, context);

    expect(item).toMatchObject({
      id: "envio-1",
      label: "11/12/2026, 14:05",
      description: "OpenAI · gpt-4.1-mini · 25 tokens · 2 datos sensibles",
      icon: "shield",
      contextValue: "historyEntry",
      accessibilityLabel: "11/12/2026, 14:05, OpenAI, gpt-4.1-mini, 25 tokens, 2 datos sensibles",
    });
    expect(item.tooltip.split("\n")).toEqual([
      "Chat: Revisar el despliegue",
      "Tokens: 20 de entrada, 5 de salida, 25 en total",
      "Datos sensibles:",
      "Token de GitHub: 1",
      "Secreto enmascarado antes en este chat: 1",
    ]);
  });

  it("sin datos sensibles, lo dice con texto y no solo con el icono", () => {
    const item = toHistoryItem({ ...entry, detections: [] }, context);

    expect(item.icon).toBe("circle-outline");
    expect(item.description).toBe("OpenAI · gpt-4.1-mini · 25 tokens · sin datos sensibles");
    expect(item.tooltip.split("\n")).toContain("Sin datos sensibles");
    expect(item.accessibilityLabel).toContain("sin datos sensibles");
  });

  it("usa el singular con un dato sensible y un token", () => {
    const item = toHistoryItem({
      ...entry, tokens: { input: 1, output: 0, total: 1 }, detections: [{ type: "github-token", count: 1 }],
    }, context);

    expect(item.description).toBe("OpenAI · gpt-4.1-mini · 1 token · 1 dato sensible");
  });

  it("distingue los tokens sin datos del cero confirmado", () => {
    const unknown = toHistoryItem({ ...entry, tokens: { input: null, output: null, total: null } }, context);
    const partial = toHistoryItem({ ...entry, tokens: { input: 0, output: null, total: null } }, context);

    expect(unknown.description).toBe("OpenAI · gpt-4.1-mini · tokens sin datos · 2 datos sensibles");
    expect(unknown.tooltip.split("\n")).toContain("Tokens: sin datos");
    expect(partial.tooltip.split("\n")).toContain("Tokens: 0 de entrada, sin datos de salida, sin datos en total");
  });

  it("indica el nivel cuando la pareja la eligió el modo Auto", () => {
    const item = toHistoryItem({ ...entry, pair: { providerId: "groq", model: "openai/gpt-oss-20b", level: 1 } }, {
      ...context, providerName: "Groq",
    });

    expect(item.description).toBe("Groq · openai/gpt-oss-20b · 25 tokens · 2 datos sensibles");
    expect(item.tooltip.split("\n")).toContain("Elegido por el modo Auto (nivel 1)");
  });

  it("si el chat ya no existe, lo indica y no ofrece borrar sus datos sensibles guardados", () => {
    const item = toHistoryItem(entry, { providerName: "OpenAI", chatTitle: undefined });

    expect(item.contextValue).toBe("historyEntryWithoutChat");
    expect(item.description).toBe("OpenAI · gpt-4.1-mini · 25 tokens · 2 datos sensibles · chat eliminado");
    expect(item.tooltip.split("\n")[0]).toBe("Este chat se eliminó junto con sus datos sensibles guardados.");
    expect(item.accessibilityLabel).toMatch(/, chat eliminado$/);
  });
});
