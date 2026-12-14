import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("explica que el gasto y el presupuesto no están disponibles sin inventar porcentajes", () => {
  const html = renderHome([{ id: "fake", name: "Proveedor ficticio", status: "valid" }]);
  expect(html).toContain("Consumo no disponible");
  expect(html).not.toContain('aria-valuenow');
});
