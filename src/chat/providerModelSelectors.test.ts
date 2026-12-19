import { afterEach, expect, it } from "vitest";
import type { HTMLSelectElement, Window } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

let page: Window | undefined;
afterEach(async () => { await page?.happyDOM.close(); page = undefined; });

it("al cambiar de proveedor ofrece sus modelos y comunica la selección", async () => {
  const { Window } = await import("happy-dom"); page = new Window();
  const doc = new page.DOMParser().parseFromString(conversationHtml("test"), "text/html");
  const script = doc.querySelector("script")?.textContent ?? ""; doc.querySelector("script")?.remove();
  page.document.head.innerHTML = doc.head.innerHTML; page.document.body.innerHTML = doc.body.innerHTML;
  const posted: unknown[] = [];
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage: (value: unknown) => posted.push(value) }));
  const pairs = [
    { providerId: "uno", providerName: "Proveedor uno", model: "modelo-a", available: true },
    { providerId: "dos", providerName: "Proveedor dos", model: "modelo-b", available: true },
    { providerId: "dos", providerName: "Proveedor dos", model: "modelo-c", available: true },
  ];
  page.dispatchEvent(new page.MessageEvent("message", { data: { type: "selection", pairs, selected: pairs[0], auto: { enabled: false } } }));
  const provider = page.document.querySelector<HTMLSelectElement>("#provider");
  const model = page.document.querySelector<HTMLSelectElement>("#model")!;
  expect(provider?.value).toBe("uno");
  provider!.value = "dos"; provider!.dispatchEvent(new page.Event("change"));
  expect(model.selectedOptions[0]?.textContent).toBe("modelo-b");
  expect([...model.querySelectorAll("optgroup")].filter((group) => !group.hidden).map((group) => group.label)).toEqual(["Proveedor dos"]);
  expect(posted).toContainEqual({ type: "select", providerId: "dos", model: "modelo-b" });
});
