import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import * as extension from "../extension";

it("declara Inicio junto a la vista nativa de proveedores", () => {
  const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
  expect(manifest.contributes.views.aura.map((view: { id: string }) => view.id)).toEqual(
    expect.arrayContaining(["aura.home", "aura.providers"]),
  );
});

it("ofrece acciones nativas de chat, proveedores y cuenta sin incluir credenciales", () => {
  const register = Reflect.get(extension, "registerHomeView");
  expect(register).toBeTypeOf("function");
  if (typeof register !== "function") return;
  let provider: { getChildren(): Array<{ label: string; command: { command: string }; iconPath: unknown }> } | undefined;
  const api = {
    window: { createTreeView: vi.fn((_id: string, options: { treeDataProvider: typeof provider }) => {
      provider = options.treeDataProvider;
      return { dispose() {} };
    }) },
    TreeItem: class { constructor(public label: string) {} },
    TreeItemCollapsibleState: { None: 0 },
    ThemeIcon: class { constructor(public id: string) {} },
  };
  register(api);
  expect(api.window.createTreeView).toHaveBeenCalledWith("aura.home", expect.anything());
  const items = provider?.getChildren() ?? [];
  expect(items.map((item) => item.command.command)).toEqual([
    "aura.chat.open", "aura.providers.focus", "aura.account.create", "aura.account.login", "aura.account.logout",
  ]);
  expect(items.every((item) => item.label && item.iconPath)).toBe(true);
  expect(JSON.stringify(items)).not.toMatch(/token|contraseña|API Key/i);
});
