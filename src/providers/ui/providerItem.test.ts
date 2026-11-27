import { describe, expect, it } from "vitest";
import type { ProviderView } from "../providersService";
import { toProviderItem } from "./providerItem";

function view(overrides: Partial<ProviderView> = {}): ProviderView {
  return {
    id: "openai",
    name: "OpenAI",
    models: ["gpt-4.1", "gpt-4.1-mini"],
    status: "valid",
    lastCheckedAt: "2026-11-25T10:00:00.000Z",
    maskedApiKey: "••••••••a1b2",
    ...overrides,
  };
}

describe("elemento de la lista de proveedores", () => {
  it("muestra el nombre, la clave enmascarada y el identificador del proveedor", () => {
    const item = toProviderItem(view());

    expect(item).toMatchObject({
      id: "openai",
      label: "OpenAI",
      description: "••••••••a1b2",
      contextValue: "provider",
    });
  });

  it.each([
    ["unchecked", "circle-outline", "Sin comprobar"],
    ["valid", "pass", "Conexión correcta"],
    ["invalid", "error", "La última comprobación falló"],
  ] as const)("representa el estado %s con un icono y un texto", (status, icon, text) => {
    const item = toProviderItem(view({ status }));

    expect(item.icon).toBe(icon);
    expect(item.tooltip).toContain(text);
    expect(item.accessibilityLabel).toContain(text.toLowerCase());
  });

  it("avisa de que el proveedor no tiene API Key", () => {
    const { maskedApiKey: _omitted, ...withoutKey } = view();
    const item = toProviderItem(withoutKey);

    expect(item.description).toBe("Sin API Key");
    expect(item.icon).toBe("warning");
    expect(item.tooltip).toContain("Este proveedor no tiene API Key. Edítalo para añadirla.");
    expect(item.accessibilityLabel).toBe("OpenAI, sin API Key");
  });

  it("incluye en el tooltip los modelos y la fecha de la última comprobación", () => {
    const item = toProviderItem(view());

    expect(item.tooltip).toContain("Modelos: gpt-4.1, gpt-4.1-mini");
    expect(item.tooltip).toContain(
      `Última comprobación: ${new Date("2026-11-25T10:00:00.000Z").toLocaleString("es-ES")}`,
    );
  });

  it("indica en el tooltip cuando el proveedor no se ha comprobado nunca", () => {
    const { lastCheckedAt: _omitted, ...neverChecked } = view({ status: "unchecked" });

    expect(toProviderItem(neverChecked).tooltip).toContain("Última comprobación: nunca");
  });

  it("anuncia al lector de pantalla el estado y el final de la clave", () => {
    expect(toProviderItem(view()).accessibilityLabel).toBe(
      "OpenAI, conexión correcta, clave terminada en a1b2",
    );
  });

  it("no anuncia caracteres de la clave cuando la versión enmascarada no muestra ninguno", () => {
    const item = toProviderItem(view({ maskedApiKey: "••••••••" }));

    expect(item.description).toBe("••••••••");
    expect(item.accessibilityLabel).toBe("OpenAI, conexión correcta, clave guardada");
  });
});
