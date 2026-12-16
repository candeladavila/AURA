import { expect, it, vi } from "vitest";
import { renderHome } from "./homeHtml";
import { registerHomeView } from "./homeView";

it("muestra la conexión con ChatGPT sin proveedores con facturación mensual", async () => {
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  try {
    let onMessage: ((message: unknown) => Promise<void>) | undefined;
    const webview = {
      html: "",
      onDidReceiveMessage: (listener: typeof onMessage) => { onMessage = listener; },
      postMessage: async (data: unknown) => { page.dispatchEvent(new page.MessageEvent("message", { data })); },
    };
    const connection = { supported: () => true, view: async () => undefined, act: vi.fn() };
    registerHomeView({ window: { registerWebviewViewProvider: (_id: string, provider: {
      resolveWebviewView(view: unknown): void;
    }) => {
      provider.resolveWebviewView({ webview, onDidChangeVisibility() {}, onDidDispose() {} });
      return { dispose() {} };
    } } } as never, {
      listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }),
      subscriptions: { chatGpt: connection, read: async () => ({ status: "unavailable" }), manage: async () => {} },
    });
    await vi.waitFor(() => expect(webview.html).toContain("Continuar con ChatGPT"));
    page.document.write(webview.html);
    new Function("window", "document", "acquireVsCodeApi", page.document.querySelector("script")?.textContent ?? "")(
      page, page.document, () => ({ postMessage: onMessage }),
    );
    page.document.querySelector<HTMLButtonElement>('[data-page="providers"]')?.click();
    const button = page.document.querySelector<HTMLButtonElement>('[data-subscription-action="connect"]');
    await vi.waitFor(() => expect(button?.closest("[hidden]")).toBeNull());
    button?.click();
    expect(connection.act).toHaveBeenCalledWith("connect");
  } finally { await page.happyDOM.close(); }
});

it("muestra la suscripción y el porcentaje restante de su ventana oficial", async () => {
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  try {
    page.document.write(renderHome([], [], undefined, true, "providers"));
    const sent: unknown[] = [];
    new Function("window", "document", "acquireVsCodeApi", page.document.querySelector("script")?.textContent ?? "")(
      page, page.document, () => ({ postMessage: (message: unknown) => sent.push(message) }),
    );
    const card = page.document.querySelector('[data-subscription-provider="chatgpt"]');
    expect(card).not.toBeNull();
    card!.querySelector("button")!.dispatchEvent(new page.MouseEvent("click", { bubbles: true }));
    expect(sent).toContainEqual({ subscriptionAction: "refresh", provider: "chatgpt" });
    page.dispatchEvent(new page.MessageEvent("message", {
      data: { type: "subscriptionUsage", provider: "chatgpt", result: {
        status: "available", plan: "Plus", windows: [{ label: "5 horas", remaining: 75, resetsAt: "2099-12-01T10:00:00.000Z" }],
      } },
    }));
    expect(card?.textContent).toContain("Suscripción ChatGPT Plus");
    expect(card?.textContent).toMatch(/5 horas.*75.*disponible/);
    expect(card?.textContent).toContain("Cuota mensual no disponible");
    expect(card?.querySelector("progress")?.value).toBe(75);
    page.dispatchEvent(new page.MessageEvent("message", {
      data: { type: "chatGptConnection", connected: false },
    }));
    const connect = card?.querySelector<HTMLButtonElement>('[data-subscription-action="connect"]');
    expect(connect?.hidden).toBe(false);
    connect?.dispatchEvent(new page.MouseEvent("click", { bubbles: true }));
    expect(sent).toContainEqual({ subscriptionAction: "connect", provider: "chatgpt" });
  } finally { await page.happyDOM.close(); }
});
