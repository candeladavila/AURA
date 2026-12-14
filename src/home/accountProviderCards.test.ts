import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("muestra estado y acciones dentro de la tarjeta de cada proveedor", () => {
  const html = renderHome([{ id: "fake", name: "Proveedor ficticio", status: "valid" }]);
  expect(html).toMatch(/Proveedor ficticio[\s\S]*Conectado[\s\S]*Comprobar conexión[\s\S]*Editar[\s\S]*Eliminar/);
});

it("incluye Cuenta a la derecha de Historial", () => {
  const html = renderHome([]);
  expect(html).toContain('data-page="account"');
  expect(html.indexOf('data-page="account"')).toBeGreaterThan(html.indexOf('data-page="history"'));
});

it("diferencia la cuenta activa del acceso sin sesión", () => {
  const signedIn = renderHome([], [], "test-nonce", true);
  const guest = renderHome([], [], "test-nonce", false);
  expect(signedIn).toContain("Sesión iniciada");
  expect(guest).toContain("Sin iniciar sesión");
});
