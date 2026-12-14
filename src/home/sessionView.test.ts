import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

function setup(signedIn: boolean) {
  let resolver: { resolveWebviewView(view: unknown): void } | undefined;
  let onMessage: ((message: unknown) => void) | undefined;
  const api = { window: { registerWebviewViewProvider: (_id: string, value: typeof resolver) => { resolver = value; return { dispose() {} }; } }, commands: { executeCommand: vi.fn(async () => {}) } };
  const deps = { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => signedIn };
  registerHomeView(api as never, deps);
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof onMessage) => { onMessage = fn; } };
  resolver?.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  return { webview, message: (command: string) => onMessage?.({ command }), api };
}

it("ofrece iniciar sesión o continuar sin cuenta cuando no hay sesión", async () => {
  const view = setup(false);
  await vi.waitFor(() => expect(view.webview.html).toContain("Continuar sin cuenta"));
  expect(view.webview.html).toContain("Iniciar sesión");
  view.message("aura.home.guest");
  await vi.waitFor(() => expect(view.webview.html).toContain("Conversaciones recientes"));
});

it("muestra Inicio directamente cuando hay una sesión activa", async () => {
  const view = setup(true);
  await vi.waitFor(() => expect(view.webview.html).toContain("Conversaciones recientes"));
  expect(view.webview.html).not.toContain("Continuar sin cuenta");
});
