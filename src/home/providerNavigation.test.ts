import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("solo ejecuta acciones de gestión para proveedores presentes en la lista", async () => {
  let resolver: { resolveWebviewView(view: unknown): void } | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const executeCommand = vi.fn(async () => {});
  const api = { window: { registerWebviewViewProvider: (_id: string, value: typeof resolver) => { resolver = value; return { dispose() {} }; } }, commands: { executeCommand } };
  registerHomeView(api as never, { listProviders: async () => [{ id: "fake", name: "Proveedor", status: "valid", models: [], maskedApiKey: "••••••••" }], listChats: () => [], onChanged: () => ({ dispose() {} }) });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolver?.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain('data-provider="fake"'));
  receive?.({ command: "aura.providers.delete", provider: "otro" });
  expect(executeCommand).not.toHaveBeenCalled();
  receive?.({ command: "aura.providers.delete", provider: "fake" });
  expect(executeCommand).toHaveBeenCalledWith("aura.providers.delete", { id: "fake" });
});
