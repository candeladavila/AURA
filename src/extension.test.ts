import { expect, it, vi } from "vitest";
import * as extension from "./extension";

type Open = (
  createPanel: () => unknown,
  open: (webview: unknown) => Promise<{ dispose(): unknown }>,
  showError: (message: string) => unknown,
) => Promise<void>;

function fakePanel() {
  let onDispose: (() => unknown) | undefined;
  const panel = {
    webview: { html: "" },
    dispose: vi.fn(() => { onDispose?.(); }),
    onDidDispose: vi.fn((listener: () => unknown) => { onDispose = listener; return { dispose() {} }; }),
  };
  return panel;
}

function openPanel(): Open {
  const open: unknown = Reflect.get(extension, "openConversationPanel");
  expect(open).toBeTypeOf("function");
  if (typeof open !== "function") throw new Error("No se puede abrir el panel de la conversación.");
  return open as Open;
}

it("cierra el panel y avisa si no se puede abrir la conversación", async () => {
  const panel = fakePanel();
  const showError = vi.fn();

  await openPanel()(() => panel, async () => { throw new Error("fallo ficticio"); }, showError);

  expect(panel.dispose).toHaveBeenCalledOnce();
  expect(showError).toHaveBeenCalledWith("No se pudo abrir la conversación.");
});

it("libera la escucha de la conversación al cerrar el panel", async () => {
  const panel = fakePanel();
  const listener = { dispose: vi.fn() };
  const open = vi.fn(async (_webview: unknown) => listener);

  await openPanel()(() => panel, open, vi.fn());

  expect(open).toHaveBeenCalledWith(panel.webview);
  expect(listener.dispose).not.toHaveBeenCalled();
  panel.dispose();
  expect(listener.dispose).toHaveBeenCalledOnce();
});

it("libera la escucha si el panel se cierra mientras se abre la conversación", async () => {
  const panel = fakePanel();
  const listener = { dispose: vi.fn() };
  let finishOpening: (value: { dispose(): unknown }) => void = () => {};
  const opening = new Promise<{ dispose(): unknown }>((resolve) => { finishOpening = resolve; });

  const done = openPanel()(() => panel, () => opening, vi.fn());
  panel.dispose();
  finishOpening(listener);
  await done;

  expect(listener.dispose).toHaveBeenCalledOnce();
});
