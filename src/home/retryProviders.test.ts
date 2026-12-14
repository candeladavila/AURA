import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("permite reintentar la carga de proveedores desde el error", async () => {
  let resolve: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const listProviders = vi.fn().mockRejectedValueOnce(new Error("error simulado")).mockResolvedValue([{ id: "fake", name: "Proveedor", status: "valid", models: [], maskedApiKey: "••••" }]);
  const api = { window: { registerWebviewViewProvider: (_id: string, value: { resolveWebviewView: typeof resolve }) => { resolve = value.resolveWebviewView; return { dispose() {} }; } }, commands: { executeCommand: vi.fn() } };
  registerHomeView(api as never, { listProviders, listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => true });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolve?.({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain('data-command="aura.home.retry"'));
  expect(webview.html).toContain("No se pudieron cargar los proveedores");
  receive?.({ command: "aura.home.retry" });
  await vi.waitFor(() => expect(webview.html).toContain('data-provider="fake"'));
  expect(webview.html).not.toContain("No se pudieron cargar los proveedores");
  expect(listProviders).toHaveBeenCalledTimes(2);
});
