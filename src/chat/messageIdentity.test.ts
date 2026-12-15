import { afterEach, expect, it } from "vitest";
import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

let page: Window | undefined;
afterEach(async () => { await page?.happyDOM.close(); page = undefined; });

it("identifica de forma accesible los mensajes del usuario y de AURA", async () => {
  const { Window } = await import("happy-dom"); page = new Window();
  const doc = new page.DOMParser().parseFromString(conversationHtml("test"), "text/html");
  const script = doc.querySelector("script")?.textContent ?? ""; doc.querySelector("script")?.remove();
  page.document.head.innerHTML = doc.head.innerHTML; page.document.body.innerHTML = doc.body.innerHTML;
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {} }));
  page.dispatchEvent(new page.MessageEvent("message", { data: { type: "accepted", text: "Hola" } }));
  page.dispatchEvent(new page.MessageEvent("message", { data: { type: "reply", text: "Respuesta" } }));
  expect(page.document.querySelector(".user")?.getAttribute("aria-label")).toBe("Tu mensaje");
  expect(page.document.querySelector(".assistant")?.getAttribute("aria-label")).toBe("Respuesta de AURA");
});
