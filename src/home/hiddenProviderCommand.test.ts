import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("no abre la vista oculta de proveedores desde la webview", async () => {
  let resolve: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const executeCommand = vi.fn();
  const api = { window: { registerWebviewViewProvider: (_id: string, value: { resolveWebviewView: typeof resolve }) => { resolve = value.resolveWebviewView; return { dispose() {} }; } }, commands: { executeCommand } };
  registerHomeView(api as never, { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }) });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolve?.({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("Conversaciones recientes"));
  receive?.({ command: "aura.providers.focus" });
  expect(executeCommand).not.toHaveBeenCalled();
});
