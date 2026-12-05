import * as assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as vscode from "vscode";
import { toProviderItem } from "../../providers/ui/providerItem";
import { createProvidersViewHost } from "../../providers/ui/vscodeHost";
import { openConversation } from "../../chat/conversationView";
import type { ChatHistory } from "../../chat/chatHistory";
import { transportKind } from "../../account/selectTransport";

const manifest = JSON.parse(readFileSync(resolve(__dirname, "../../../package.json"), "utf8"));
const extensionId = `${manifest.publisher ?? "undefined_publisher"}.${manifest.name}`;
const fakeKey = "sk-test-FAKE-000000000000a1b2";

type Check = [name: string, run: () => Promise<void> | void];

/** Da tiempo a VS Code a mostrar el siguiente paso de un QuickPick o InputBox. */
function pause(ms = 500): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Falla si la operación no termina a tiempo, en vez de dejar la prueba colgada. */
async function withTimeout<T>(operation: Thenable<T>, message: string, ms = 5000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  try {
    return await Promise.race([Promise.resolve(operation), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const checks: Check[] = [
  ["la extensión se activa sin errores", async () => {
    const extension = vscode.extensions.getExtension(extensionId);
    assert.ok(extension, "no se encuentra la extensión");
    await extension.activate();
    assert.equal(extension.isActive, true);
  }],

  ["la extensión registra el comando para abrir un chat", async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes("aura.chat.open"), "falta el comando aura.chat.open");
  }],

  ["la extensión registra los comandos de cuenta (HU01-T03)", async () => {
    const commands = await vscode.commands.getCommands(true);
    for (const command of ["aura.account.create", "aura.account.login", "aura.account.logout"]) {
      assert.ok(commands.includes(command), `falta el comando ${command}`);
    }
  }],

  ["los comandos de cuenta eligen el transporte que confía en los certificados del sistema (HU01-T03)", () => {
    // VS Code 1.95 (la versión mínima) no adapta fetch a los certificados del sistema; las versiones recientes sí.
    const expected = vscode.version === "1.95.0" ? "node:https" : "fetch";
    assert.equal(transportKind(vscode.workspace.getConfiguration("http")), expected);
  }],

  ["la conversación se abre en una webview real de VS Code", async () => {
    const extension = vscode.extensions.getExtension<ChatHistory>(extensionId);
    assert.ok(extension, "no se encuentra la extensión");
    const history = await extension.activate();
    const panel = vscode.window.createWebviewPanel("aura.chat.test", "Chat de prueba", vscode.ViewColumn.Active, { enableScripts: true });
    try {
      const listener = await openConversation({
        history, webview: panel.webview,
        providers: { listProviders: async () => [], listCatalog: async () => [] },
        chatEndpoints: { simulado: "https://proveedor.invalid/chat" },
        selections: { get: () => undefined, remember: async () => {}, initialPair: () => undefined },
        openProviders: () => undefined,
        credentials: { getApiKey: async () => "clave-ficticia" },
      });
      assert.match(panel.webview.html, /AURA CHAT/);
      assert.match(panel.webview.html, /Content-Security-Policy/);
      listener.dispose();
    } finally {
      panel.dispose();
    }
  }],

  ["el comando abre el chat con el selector de modelo, sin preguntar antes por la pareja", async () => {
    await withTimeout(
      vscode.commands.executeCommand("aura.chat.open"),
      "aura.chat.open no terminó: no debe preguntar por la pareja antes de abrir el chat",
    );
    await pause();
    const tab = vscode.window.tabGroups.all.flatMap((group) => group.tabs).find((item) => item.label === "AURA Chat");
    assert.ok(tab, "no se abrió la pestaña del chat");
    await vscode.window.tabGroups.close(tab);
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

  ["la vista registra sus cinco comandos al activarse", async () => {
    const commands = await vscode.commands.getCommands(true);
    const expected = ["aura.providers.add", "aura.providers.refresh", "aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete"];
    for (const command of expected) {
      assert.ok(commands.includes(command), `falta el comando ${command}`);
    }
  }],

  ["Actualizar recarga la vista sin errores", async () => {
    await vscode.commands.executeCommand("aura.providers.focus");
    await withTimeout(vscode.commands.executeCommand("aura.providers.refresh"), "Actualizar no termina");
  }],

  ["Probar conexión, Editar y Eliminar sin proveedor seleccionado no hacen nada", async () => {
    await withTimeout(vscode.commands.executeCommand("aura.providers.testConnection"), "Probar conexión no termina");
    await withTimeout(vscode.commands.executeCommand("aura.providers.edit"), "Editar no termina");
    await withTimeout(vscode.commands.executeCommand("aura.providers.delete"), "Eliminar no termina");
  }],

  // VS Code no ofrece una API para saber qué paso de un QuickPick está abierto ni para escribir en un
  // InputBox: esta comprobación solo garantiza que el alta se abre y que Esc la termina sin errores.
  // El recorrido de los pasos lo cubren las pruebas unitarias de addProviderFlow.
  ["el alta se abre en VS Code real y Esc la cancela sin errores", async () => {
    const done = vscode.commands.executeCommand("aura.providers.add");
    await pause();
    await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    await pause();
    await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    await pause();
    await vscode.commands.executeCommand("workbench.action.closeQuickOpen");
    await withTimeout(done, "el alta no termina al pulsar Esc");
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
      let detail = String(error);
      if (error instanceof Error) detail = error.message;
      console.log(`    ${detail}`);
    }
  }
  console.log(`\n  ${checks.length - failures} correctas, ${failures} fallidas (${checks.length} en total)`);
  if (failures > 0) throw new Error(`${failures} pruebas de integración fallidas`);
}
