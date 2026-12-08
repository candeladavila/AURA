import { describe, expect, it } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { classifyByRules } from "./ruleLevel";

const masked = (text: string) => text as MaskedText;

describe("nivel 0: reglas por palabras (HU12-T02)", () => {
  it.each([
    ["Depura la excepción de conexión", "depuracion"],
    ["Encuentra el error en mi código", "depuracion"],
    ["Implementa una función de búsqueda", "implementacion"],
    ["Escribe un método de ordenación", "implementacion"],
    ["Verifica la cobertura de pruebas", "pruebas"],
    ["Explica qué es una promesa", "explicacion"],
    ["Describe cómo funciona SQLite", "explicacion"],
  ])("clasifica «%s» como %s cuando solo coincide una categoría", (prompt, category) => {
    expect(classifyByRules(masked(prompt))).toBe(category);
  });

  it.each([
    ["no coincide ninguna categoría", "Hola"],
    ["coinciden dos categorías", "Error al ejecutar los tests"],
    ["coinciden otras dos categorías", "Explica e implementa una clase"],
  ])("se abstiene si %s", (_case, prompt) => {
    expect(classifyByRules(masked(prompt))).toBeUndefined();
  });

  it("trata los marcadores de secreto como opacos", () => {
    expect(classifyByRules(masked("Revisa <SECRET_test-1_1>"))).toBeUndefined();
    expect(classifyByRules(masked("Explica qué contiene <SECRET_error_2>"))).toBe("explicacion");
  });

  it("no confunde una palabra con otra que la contiene", () => {
    expect(classifyByRules(masked("Revisa la testimonial y el errorlog"))).toBeUndefined();
    expect(classifyByRules(masked("Las excepciónales funciónes"))).toBeUndefined();
  });
});
