import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("muestra Inicio y oculta la vista nativa de proveedores", () => {
  const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
  const providers = manifest.contributes.views.aura.find((view: { id: string }) => view.id === "aura.providers");
  expect(providers.when).toBe("false");
  expect(manifest.contributes.views.aura.find((view: { id: string }) => view.id === "aura.home").when).not.toBe("false");
});
