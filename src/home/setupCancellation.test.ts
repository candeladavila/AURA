import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("mantiene la bienvenida si se cancela la configuración del proveedor", async () => {
  let resolve: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const api = { window: { registerWebviewViewProvider: (_id: string, value: { resolveWebviewView: typeof resolve }) => { resolve = value.resolveWebviewView; return { dispose() {} }; } }, commands: { executeCommand: vi.fn(async () => {}) } };
  registerHomeView(api as never, { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => false });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolve?.({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("Continuar sin cuenta"));
  receive?.({ command: "aura.home.setup" });
  await vi.waitFor(() => expect(api.commands.executeCommand).toHaveBeenCalled());
  await new Promise((done) => setTimeout(done, 10));
  expect(webview.html).toContain("Continuar sin cuenta");
});
