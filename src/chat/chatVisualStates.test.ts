import { afterEach, expect, it } from "vitest";
import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

let page: Window | undefined;
afterEach(async () => { await page?.happyDOM.close(); page = undefined; });

async function open() {
  const { Window } = await import("happy-dom");
  page = new Window();
  const parsed = new page.DOMParser().parseFromString(conversationHtml("test"), "text/html");
  const script = parsed.querySelector("script")?.textContent ?? "";
  parsed.querySelector("script")?.remove();
  page.document.head.innerHTML = parsed.head.innerHTML;
  page.document.body.innerHTML = parsed.body.innerHTML;
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {} }));
  return { document: page.document, receive: (data: unknown) => page!.dispatchEvent(new page!.MessageEvent("message", { data })) };
}

it("presenta el estado vacío y lo retira al aceptar el primer mensaje", async () => {
  const view = await open();
  const empty = view.document.getElementById("empty-chat");
  expect(empty?.textContent).toContain("Nuevo chat");
  expect(empty?.hasAttribute("hidden")).toBe(false);
  view.receive({ type: "accepted", text: "Hola" });
  expect(empty?.hasAttribute("hidden")).toBe(true);
  expect(view.document.querySelector(".user")?.textContent).toBe("Hola");
});

it("mantiene el compositor identificado y el error accesible", async () => {
  const view = await open();
  expect(view.document.querySelector('label[for="prompt"]')).not.toBeNull();
  expect(view.document.getElementById("form")?.getAttribute("aria-label")).toBe("Enviar mensaje");
  view.receive({ type: "error", message: "Error simulado", canRetry: true });
  expect(view.document.querySelector('[role="alert"]')?.textContent).toBe("Error simulado");
  expect(view.document.getElementById("retry")?.hasAttribute("hidden")).toBe(false);
});
