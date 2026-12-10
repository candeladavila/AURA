import { expect, it, vi } from "vitest";
import * as extension from "../extension";

it("elige la vista derecha desde VS Code 1.106 y la alternativa en 1.95", () => {
  const choose = Reflect.get(extension, "chatViewForVersion") as undefined | ((version: string) => string);
  expect(choose).toBeTypeOf("function");
  if (!choose) return;
  expect(choose("1.95.0")).toBe("aura.chat");
  expect(choose("1.105.1")).toBe("aura.chat");
  expect(choose("1.106.0")).toBe("aura.chatRight");
  expect(choose("1.120.0-insider")).toBe("aura.chatRight");
  expect(choose("2.0.0")).toBe("aura.chatRight");
});

it("abre una conversación en la vista lateral registrada", async () => {
  const register = Reflect.get(extension, "registerChatSidebar") as undefined | ((
    host: unknown, open: (webview: unknown) => Promise<unknown>, showError: () => void,
  ) => unknown);
  expect(register).toBeTypeOf("function");
  if (!register) return;
  let resolveView: ((view: unknown) => Promise<void>) | undefined;
  const host = { registerWebviewViewProvider: vi.fn((_id, provider) => {
    resolveView = provider.resolveWebviewView;
    return { dispose() {} };
  }) };
  const webview = { options: {} };
  const open = vi.fn(async () => ({ refresh: async () => {}, dispose() {} }));
  register(host, open, () => {});
  expect(host.registerWebviewViewProvider).toHaveBeenCalledWith("aura.chat", expect.anything(), expect.anything());
  await resolveView?.({ webview, visible: true, onDidDispose: () => ({}), onDidChangeVisibility: () => ({}) });
  expect(open).toHaveBeenCalledWith(webview);
  expect(webview.options).toEqual({ enableScripts: true });
});
