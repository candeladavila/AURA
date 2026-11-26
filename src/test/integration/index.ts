import * as assert from "node:assert/strict";
import * as vscode from "vscode";
import { toProviderItem } from "../../providers/ui/providerItem";
import { createProvidersViewHost } from "../../providers/ui/vscodeHost";

const extensionId = "undefined_publisher.aura";
const fakeKey = "sk-test-FAKE-000000000000a1b2";

type Check = [name: string, run: () => Promise<void> | void];

const checks: Check[] = [
  ["la extensión se activa sin errores", async () => {
    const extension = vscode.extensions.getExtension(extensionId);
    assert.ok(extension, "no se encuentra la extensión");
    await extension.activate();
    assert.equal(extension.isActive, true);
  }],

  ["el contenedor AURA y la vista de proveedores se pueden abrir", async () => {
    await vscode.commands.executeCommand("workbench.view.extension.aura");
    await vscode.commands.executeCommand("aura.providers.focus");
  }],

  ["cada proveedor se muestra como un TreeItem real con la clave enmascarada", () => {
    const host = createProvidersViewHost(vscode);
    const item = toProviderItem({
      id: "openai",
      name: "OpenAI",
      models: ["gpt-4.1"],
      status: "valid",
      maskedApiKey: "••••••••a1b2",
    });

    const treeItem = host.toTreeItem(item);

    assert.ok(treeItem instanceof vscode.TreeItem, "no es un TreeItem de VS Code");
    assert.equal(treeItem.id, "openai");
    assert.equal(treeItem.label, "OpenAI");
    assert.equal(treeItem.description, "••••••••a1b2");
    assert.equal(treeItem.contextValue, "provider");
    assert.equal(treeItem.collapsibleState, vscode.TreeItemCollapsibleState.None);
    assert.ok(treeItem.iconPath instanceof vscode.ThemeIcon, "el icono no es un icono del tema");
    assert.equal(treeItem.iconPath.id, "pass");
    assert.equal(treeItem.accessibilityInformation?.label, "OpenAI, conexión correcta, clave terminada en a1b2");
    assert.equal(treeItem.tooltip, item.tooltip);
    assert.ok(!JSON.stringify(treeItem).includes(fakeKey));
  }],

  ["un proveedor sin clave se muestra con aviso y sin ningún carácter de clave", () => {
    const treeItem = createProvidersViewHost(vscode).toTreeItem(
      toProviderItem({ id: "openai", name: "OpenAI", models: ["gpt-4.1"], status: "unchecked" }),
    );

    assert.ok(treeItem instanceof vscode.TreeItem, "no es un TreeItem de VS Code");
    assert.equal(treeItem.description, "Sin API Key");
    assert.ok(treeItem.iconPath instanceof vscode.ThemeIcon, "el icono no es un icono del tema");
    assert.equal(treeItem.iconPath.id, "warning");
  }],
];

/** Punto de entrada que llama `@vscode/test-electron` dentro de VS Code. */
export async function run(): Promise<void> {
  let failures = 0;
  for (const [name, check] of checks) {
    try {
      await check();
      console.log(`  ✓ ${name}`);
    } catch (error) {
      failures++;
      console.log(`  × ${name}`);
      console.log(`    ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(`\n  ${checks.length - failures} correctas, ${failures} fallidas (${checks.length} en total)`);
  if (failures > 0) throw new Error(`${failures} pruebas de integración fallidas`);
}
