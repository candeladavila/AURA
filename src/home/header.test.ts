import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("evita duplicar el nombre de la vista en la cabecera de AURA", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const view = manifest.contributes.views.aura.find((item: { id: string }) => item.id === "aura.home");
  expect(view.name).toBe(manifest.contributes.viewsContainers.activitybar.find((item: { id: string }) => item.id === "aura").title);
});
