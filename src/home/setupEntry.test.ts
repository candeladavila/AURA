import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("permite empezar configurando un proveedor desde la bienvenida", async () => {
  let resolver: { resolveWebviewView(view: unknown): void } | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const executeCommand = vi.fn(async () => {});
  const api = { window: { registerWebviewViewProvider: (_id: string, value: typeof resolver) => { resolver = value; return { dispose() {} }; } }, commands: { executeCommand } };
  registerHomeView(api as never, { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => false });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolver?.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain('data-command="aura.home.setup"'));
  receive?.({ command: "aura.home.setup" });
  expect(executeCommand).toHaveBeenCalledWith("aura.providers.add");
});
