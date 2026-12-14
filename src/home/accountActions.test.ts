import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("ofrece las acciones de cuenta disponibles cuando hay sesión", () => {
  const html = renderHome([], [], "nonce", true);
  expect(html).toContain('data-command="aura.account.edit"');
  expect(html).toContain('data-command="aura.account.delete"');
});
