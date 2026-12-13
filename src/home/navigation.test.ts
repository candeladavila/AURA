import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("muestra el contenido de Inicio sin pestañas de navegación incompletas", () => {
  const html = renderHome([]);
  expect(html).not.toContain('Navegación de AURA');
  expect(html).not.toContain('La vista de historial aún no está disponible');
  expect(html).toContain('Conversaciones recientes');
  expect(html).toContain('Añadir proveedor');
});
