import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("recuerda el modo sin cuenta al volver a registrar la vista", async () => {
  const state = new Map<string, unknown>();
  const storage = { get: (key: string) => state.get(key), update: async (key: string, value: unknown) => { state.set(key, value); } };
  let resolve: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => void) | undefined;
  const api = { window: { registerWebviewViewProvider: (_id: string, provider: { resolveWebviewView: typeof resolve }) => { resolve = provider.resolveWebviewView; return { dispose() {} }; } }, commands: { executeCommand: vi.fn() } };
  const deps = { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => false, guestState: storage };
  const open = () => { const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }; resolve?.({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} }); return webview; };
  registerHomeView(api as never, deps);
  const first = open();
  await vi.waitFor(() => expect(first.html).toContain("Continuar sin cuenta"));
  receive?.({ command: "aura.home.guest" });
  await vi.waitFor(() => expect(first.html).toContain("Conversaciones recientes"));
  registerHomeView(api as never, deps);
  const second = open();
  await vi.waitFor(() => expect(second.html).toContain("Conversaciones recientes"));
});
