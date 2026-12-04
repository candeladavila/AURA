import { expect, it, vi } from "vitest";
import * as extension from "./extension";

type Open = (
  createPanel: (options: unknown) => unknown,
  open: (webview: unknown) => Promise<{ dispose(): unknown }>,
  showError: (message: string) => unknown,
  onProvidersChanged?: (listener: () => unknown) => { dispose(): unknown },
) => Promise<void>;

function fakePanel() {
  let onDispose: (() => unknown) | undefined;
  let onViewState: (() => unknown) | undefined;
  const panel = {
    webview: { html: "" },
    visible: true,
    dispose: vi.fn(() => { onDispose?.(); }),
    onDidDispose: vi.fn((listener: () => unknown) => { onDispose = listener; return { dispose() {} }; }),
    onDidChangeViewState: vi.fn((listener: () => unknown) => { onViewState = listener; return { dispose() {} }; }),
    changeVisibility(visible: boolean) { panel.visible = visible; onViewState?.(); },
  };
  return panel;
}

function providerChanges() {
  const listeners = new Set<() => unknown>();
  const subscription = { dispose: vi.fn() };
  return {
    subscribe: (listener: () => unknown) => {
      listeners.add(listener);
      subscription.dispose.mockImplementation(() => { listeners.delete(listener); });
      return subscription;
    },
    fire() { for (const listener of listeners) listener(); },
    subscription,
  };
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

it("actualiza la lista de la conversación cuando el panel vuelve a estar visible", async () => {
  const panel = fakePanel();
  const conversation = { dispose: vi.fn(), refresh: vi.fn(async () => {}) };

  await openPanel()(() => panel, async () => conversation, vi.fn());
  panel.changeVisibility(false);
  expect(conversation.refresh).not.toHaveBeenCalled();
  panel.changeVisibility(true);

  expect(conversation.refresh).toHaveBeenCalledOnce();
});

it("actualiza la lista de la conversación cuando cambian los proveedores, hasta que se cierra el panel", async () => {
  const panel = fakePanel();
  const changes = providerChanges();
  const conversation = { dispose: vi.fn(), refresh: vi.fn(async () => {}) };

  await openPanel()(() => panel, async () => conversation, vi.fn(), changes.subscribe);
  changes.fire();
  expect(conversation.refresh).toHaveBeenCalledOnce();
  panel.dispose();
  changes.fire();

  expect(changes.subscription.dispose).toHaveBeenCalledOnce();
  expect(conversation.refresh).toHaveBeenCalledOnce();
});

it("crea el panel conservando su contenido al ocultarlo, para no perder el borrador ni los mensajes", async () => {
  const panel = fakePanel();
  const createPanel = vi.fn((_options: unknown) => panel);

  await openPanel()(createPanel, async () => ({ dispose: vi.fn(), refresh: vi.fn(async () => {}) }), vi.fn());

  expect(createPanel).toHaveBeenCalledWith({ enableScripts: true, retainContextWhenHidden: true });
});
