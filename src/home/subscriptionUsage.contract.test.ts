import { expect, it } from "vitest";
import { renderHome } from "./homeHtml";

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
  } finally { await page.happyDOM.close(); }
});
