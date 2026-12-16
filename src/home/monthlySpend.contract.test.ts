import { expect, it, vi } from "vitest";
import { renderHome } from "./homeHtml";
import { registerHomeView } from "./homeView";

const view = { status: "available", amount: 12, budget: 10, month: "2026-12", scope: "organization", currency: "USD" } as const;

it("distingue el gasto de una clave y explica por qué Groq no muestra una barra", async () => {
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  try {
    page.document.write(renderHome([
      { id: "openai", name: "OpenAI", status: "valid" },
      { id: "groq", name: "Groq", status: "valid" },
    ], [], "test", true, "providers"));
    const script = page.document.querySelector("script")?.textContent ?? "";
    new Function("window", "document", "acquireVsCodeApi", script)(
      page, page.document, () => ({ postMessage() {} }),
    );
    page.dispatchEvent(new page.MessageEvent("message", {
      data: { type: "monthlySpend", provider: "openai", result: { ...view, scope: "api-key" } },
    }));
    expect(page.document.querySelector("[data-billing-status]")?.textContent).toContain("API key");
    expect(page.document.querySelector("progress:not([hidden])")).not.toBeNull();
    expect(page.document.body.textContent).toContain("el gasto de la organización");
  } finally { await page.happyDOM.close(); }
});

it("muestra la carga y, al recibir gasto real, una barra con el importe y su ámbito", async () => {
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  try {
    page.document.write(renderHome([{ id: "openai", name: "OpenAI", status: "valid" }], [], "test", true, "providers"));
    const posted: unknown[] = [];
    const script = page.document.querySelector("script")?.textContent ?? "";
    new Function("window", "document", "acquireVsCodeApi", script)(
      page, page.document, () => ({ postMessage: (message: unknown) => posted.push(message) }),
    );
    const query = page.document.querySelector('button[data-billing-action="refresh"]')!;
    query.dispatchEvent(new page.MouseEvent("click", { bubbles: true }));
    expect(posted).toContainEqual({ billingAction: "refresh", provider: "openai" });
    const region = page.document.querySelector("[data-billing-status]")!;
    expect(region.textContent).toContain("Consultando");
    const receive = (result: unknown) => page.dispatchEvent(new page.MessageEvent("message", {
      data: { type: "monthlySpend", provider: "openai", result },
    }));
    receive(view);
    expect(region.textContent).toMatch(/12.*USD.*10.*USD/);
    expect(region.textContent).toContain("Organización");
    expect(region.textContent).toContain("2026");
    expect(page.document.querySelector("progress:not([hidden])")?.getAttribute("value")).toBe("10");
    receive({ ...view, status: "permission" });
    expect(region.textContent).toContain("permisos");
    expect(page.document.querySelector("progress:not([hidden])")).toBeNull();
  } finally { await page.happyDOM.close(); }
});

it("acepta peticiones de gasto solo para un proveedor compatible y configurado en la vista", async () => {
  let resolveView: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => Promise<void>) | undefined;
  const postMessage = vi.fn(async () => true);
  const read = vi.fn(async () => view);
  const api = { window: { registerWebviewViewProvider: (_id: string, provider: { resolveWebviewView: typeof resolveView }) => {
    resolveView = provider.resolveWebviewView;
    return { dispose() {} };
  } } };
  const deps = {
    listProviders: async () => [{ id: "openai", name: "OpenAI", status: "valid" as const, models: [] }],
    listChats: () => [], onChanged: () => ({ dispose() {} }),
    billing: { read, configure: async () => false },
  };
  registerHomeView(api as never, deps);
  const webview = { options: {}, html: "", postMessage, onDidReceiveMessage: (listener: typeof receive) => { receive = listener; } };
  resolveView?.({ webview, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("OpenAI"));
  await receive?.({ billingAction: "refresh", provider: "anthropic" });
  await receive?.({ billingAction: "refresh", provider: "openai", credential: "valor-del-webview" });
  expect(read).toHaveBeenCalledExactlyOnceWith("openai");
  expect(postMessage).toHaveBeenLastCalledWith({ type: "monthlySpend", provider: "openai", result: view });
});

it("conserva una consulta en curso y su barra al volver a renderizar Inicio", async () => {
  let resolveView: ((view: unknown) => void) | undefined;
  let receive: ((message: unknown) => Promise<void>) | undefined;
  let chatsChanged: (() => void) | undefined;
  const postMessage = vi.fn(async () => true);
  let finishRead!: (value: typeof view) => void;
  const pending = new Promise<typeof view>((resolve) => { finishRead = resolve; });
  const read = vi.fn(() => pending);
  const api = { window: { registerWebviewViewProvider: (_id: string, provider: { resolveWebviewView: typeof resolveView }) => {
    resolveView = provider.resolveWebviewView;
    return { dispose() {} };
  } } };
  registerHomeView(api as never, {
    listProviders: async () => [{ id: "openai", name: "OpenAI", status: "valid", models: [] }],
    listChats: () => [], onChanged: () => ({ dispose() {} }),
    onChatsChanged: (listener) => { chatsChanged = listener; return { dispose() {} }; },
    billing: { read, configure: async () => false },
  });
  const webview = { options: {}, html: "", postMessage, onDidReceiveMessage: (listener: typeof receive) => { receive = listener; } };
  resolveView?.({ webview, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("OpenAI"));
  const refresh = receive?.({ billingAction: "refresh", provider: "openai" });
  let previousHtml = webview.html;
  chatsChanged?.();
  await vi.waitFor(() => expect(webview.html).not.toBe(previousHtml));
  finishRead(view);
  await refresh;
  expect(postMessage).toHaveBeenLastCalledWith({ type: "monthlySpend", provider: "openai", result: view });

  previousHtml = webview.html;
  chatsChanged?.();
  await vi.waitFor(() => expect(webview.html).not.toBe(previousHtml));
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  try {
    page.document.write(webview.html);
    new Function("window", "document", "acquireVsCodeApi", page.document.querySelector("script")?.textContent ?? "")(
      page, page.document, () => ({ postMessage() {} }),
    );
    expect(page.document.querySelector("progress:not([hidden])")?.getAttribute("value")).toBe("10");
    expect(read).toHaveBeenCalledTimes(1);
  } finally { await page.happyDOM.close(); }
});
