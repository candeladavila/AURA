import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("informa del error de carga sin afirmar que no hay proveedores", async () => {
  let resolve: ((view: unknown) => void) | undefined;
  const api = { window: { registerWebviewViewProvider: (_id: string, provider: { resolveWebviewView: typeof resolve }) => { resolve = provider.resolveWebviewView; return { dispose() {} }; } }, commands: { executeCommand: vi.fn() } };
  registerHomeView(api as never, { listProviders: async () => { throw new Error("fallo simulado"); }, listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => true });
  const webview = { options: {}, html: "", onDidReceiveMessage() {} };
  resolve?.({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("No se pudieron cargar los proveedores"));
  expect(webview.html).not.toContain("Todavía no has configurado ningún proveedor");
});
