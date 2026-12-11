import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("reserva espacio para Inicio al dejar plegada inicialmente la gestión de proveedores", () => {
  const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
  const providers = manifest.contributes.views.aura.find((view: { id: string }) => view.id === "aura.providers");
  expect(providers.visibility).toBe("collapsed");
});
