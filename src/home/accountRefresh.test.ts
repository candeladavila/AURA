import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("mantiene Cuenta visible al terminar el inicio de sesión", async () => {
  let resolver: { resolveWebviewView(view: unknown): void } | undefined;
  let receive: ((message: unknown) => void) | undefined;
  let signedIn = false;
  const api = { window: { registerWebviewViewProvider: (_id: string, value: typeof resolver) => { resolver = value; return { dispose() {} }; } }, commands: { executeCommand: vi.fn(async () => { signedIn = true; }) } };
  registerHomeView(api as never, { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => signedIn });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } };
  resolver?.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("Continuar sin cuenta"));
  receive?.({ command: "aura.home.guest" });
  await vi.waitFor(() => expect(webview.html).toContain('data-page="account"'));
  receive?.({ page: "account" });
  receive?.({ command: "aura.account.login" });
  await vi.waitFor(() => expect(webview.html).toContain("Sesión iniciada"));
  expect(webview.html).toContain('data-screen="account"');
  expect(webview.html).not.toContain('data-screen="account" hidden');
});
