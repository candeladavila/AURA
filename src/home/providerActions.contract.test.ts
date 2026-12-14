import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";
import { registerProvidersView } from "../providers/ui/providersView";

it("entrega a los comandos reales de proveedores el identificador seleccionado en Inicio", async () => {
  const commands = new Map<string, (...args: unknown[]) => unknown>();
  const flows = { add: vi.fn(), edit: vi.fn(async () => {}), delete: vi.fn(async () => {}), testConnection: vi.fn(async () => {}) };
  const host = { createTreeView: () => ({ dispose() {} }), registerCommand: (id: string, callback: (...args: unknown[]) => unknown) => { commands.set(id, callback); return { dispose() {} }; }, setContext: async () => {}, withViewProgress: (task: () => Promise<unknown>) => task(), toTreeItem: (item: unknown) => item, flowUi: {} };
  registerProvidersView(host as never, { service: {} as never, checkableProviders: [], flows: flows as never });
  let resolve: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const executeCommand = vi.fn((id: string, ...args: unknown[]) => commands.get(id)?.(...args));
  const api = { window: { registerWebviewViewProvider: (_id: string, value: { resolveWebviewView: typeof resolve }) => { resolve = value.resolveWebviewView; return { dispose() {} }; } }, commands: { executeCommand } };
  registerHomeView(api as never, { listProviders: async () => [{ id: "fake", name: "Proveedor ficticio", status: "valid", models: [], maskedApiKey: "••••" }], listChats: () => [], onChanged: () => ({ dispose() {} }) });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolve?.({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain('data-provider="fake"'));
  for (const command of ["aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete"]) receive?.({ command, provider: "fake" });
  await vi.waitFor(() => { for (const flow of [flows.testConnection, flows.edit, flows.delete]) expect(flow).toHaveBeenCalledWith(expect.anything(), "fake"); });
  receive?.({ command: "aura.providers.delete", provider: "otro" });
  expect(flows.delete).toHaveBeenCalledTimes(1);
});
