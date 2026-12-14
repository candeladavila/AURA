import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("muestra el contenido de Inicio con la navegación solicitada", () => {
  const html = renderHome([]);
  expect(html).toContain('Navegación de AURA');
  expect(html).toContain('Conversaciones recientes');
  expect(html).toContain('Añadir proveedor');
});
