import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { registerHomeView } from "./homeView";

it("declara Inicio visual y mantiene oculta la vista nativa de proveedores", () => {
  const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
  expect(manifest.contributes.views.aura).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: "aura.home", type: "webview" }),
    expect.objectContaining({ id: "aura.providers", when: "false" }),
  ]));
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
