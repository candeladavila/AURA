import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";
import { maskSecrets } from "../masking/mask-secrets";

it("declara Inicio visual y mantiene oculta la vista nativa de proveedores", () => {
  const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
  expect(manifest.contributes.views.aura).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: "aura.home", type: "webview" }),
    expect.objectContaining({ id: "aura.providers", when: "false" }),
  ]));
});

it("abre y gestiona solo chats existentes desde el historial de Inicio", async () => {
  const date = new Date();
  const chat = { id: "local", title: maskSecrets("Chat guardado"), createdAt: date, lastActivityAt: date };
  let resolveView: ((view: unknown) => void) | undefined;
  let onMessage: ((message: unknown) => Promise<void>) | undefined;
  const onChatAction = vi.fn();
  const api = { window: { registerWebviewViewProvider: (_id: string, provider: { resolveWebviewView: typeof resolveView }) => {
    resolveView = provider.resolveWebviewView;
    return { dispose() {} };
  } }, commands: { executeCommand: vi.fn() } };
  const deps = { listProviders: async () => [], listChats: () => [chat], onChanged: () => ({ dispose() {} }), onChatAction };
  registerHomeView(api as never, deps);
  const webview = { options: {}, html: "", onDidReceiveMessage: (listener: typeof onMessage) => { onMessage = listener; } };
  resolveView?.({ webview, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain('data-chat-id="local"'));
  await onMessage?.({ chatAction: "openChat", chatId: "local" });
  await onMessage?.({ chatAction: "renameChat", chatId: "local" });
  await onMessage?.({ chatAction: "deleteChat", chatId: "falso" });
  expect(onChatAction.mock.calls).toEqual([
    [{ type: "openChat", chatId: "local" }],
    [{ type: "renameChat", chatId: "local" }],
  ]);
});

it("conecta solo las acciones permitidas y actualiza los datos sin enviar credenciales", async () => {
  const register = registerHomeView;
  expect(register).toBeTypeOf("function");
  if (typeof register !== "function") return;
  let provider: { resolveWebviewView(view: unknown): void } | undefined;
  let onMessage: ((message: unknown) => void) | undefined;
  let changed: (() => void) | undefined;
  const executeCommand = vi.fn();
  const api = { window: { registerWebviewViewProvider: vi.fn((_id: string, value: typeof provider) => {
    provider = value; return { dispose() {} };
  }) }, commands: { executeCommand } };
  const listProviders = vi.fn(async () => [{ name: "Proveedor", status: "valid", maskedApiKey: "••••••••abcd" }]);
  register(api as never, { listProviders: listProviders as never, listChats: () => [], onChanged: (fn: () => void) => { changed = fn; return { dispose() {} }; } });
  const webview = { options: {}, html: "", onDidReceiveMessage: (fn: typeof onMessage) => { onMessage = fn; } };
  provider?.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("Proveedor"));
  expect(webview.html).not.toContain("abcd");
  onMessage?.({ command: "aura.chat.open" });
  onMessage?.({ command: "workbench.action.closeWindow" });
  expect(executeCommand).toHaveBeenCalledOnce();
  expect(executeCommand).toHaveBeenCalledWith("aura.chat.open");
  changed?.();
  await vi.waitFor(() => expect(listProviders).toHaveBeenCalledTimes(2));
});
