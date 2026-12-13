import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("ofrece abrir la vista de historial implementada desde Inicio", () => {
  const html = renderHome([]);
  expect(html).toContain('data-command="aura.history.focus"');
  expect(html).not.toContain('La vista para recuperar conversaciones anteriores aún no está disponible.');
});

it("mantiene el historial nativo fuera del panel de Inicio", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  expect(manifest.contributes.views.auraHistory).toEqual(expect.arrayContaining([expect.objectContaining({ id: "aura.history" })]));
  expect(manifest.contributes.views.aura).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: "aura.history" })]));
});
