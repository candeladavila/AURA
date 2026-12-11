import { expect, it } from "vitest";
import * as extension from "../extension";

it("muestra Inicio con la composición de proveedores y accesos, sin revelar claves", () => {
  const render = Reflect.get(extension, "renderHome");
  expect(render).toBeTypeOf("function");
  if (typeof render !== "function") return;
  const html: string = render([
    { name: "Proveedor ficticio", status: "valid", maskedApiKey: "••••••••abcd" },
    { name: "Otro", status: "unchecked" },
  ]);
  expect(html).toContain("Proveedores");
  expect(html).toContain("Proveedor ficticio");
  expect(html).toContain("Conectado");
  expect(html).toContain("Sin comprobar");
  expect(html).toContain("Conversaciones recientes");
  expect(html).toContain("Abrir chat");
  expect(html).toContain("Iniciar sesión");
  expect(html).not.toContain("abcd");
});

it("escapa los nombres de proveedores para impedir que se ejecuten como HTML", () => {
  const render = Reflect.get(extension, "renderHome");
  expect(render).toBeTypeOf("function");
  if (typeof render !== "function") return;
  const html: string = render([{ name: "<img src=x>", status: "invalid" }]);
  expect(html).not.toContain("<img src=x>");
  expect(html).toContain("&lt;img src=x&gt;");
});
