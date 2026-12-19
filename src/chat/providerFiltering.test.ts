import { expect, it } from "vitest";
import type { HTMLSelectElement } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

it("solo ofrece modelos del proveedor seleccionado", async () => {
  const { Window } = await import("happy-dom");
  const page = new Window();
  try {
    const doc = new page.DOMParser().parseFromString(conversationHtml("test"), "text/html");
    const script = doc.querySelector("script")?.textContent ?? "";
    doc.querySelector("script")?.remove();
    page.document.head.innerHTML = doc.head.innerHTML;
    page.document.body.innerHTML = doc.body.innerHTML;
    new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {} }));
    const pairs = [
      { providerId: "uno", providerName: "Uno", model: "modelo-a", available: true },
      { providerId: "dos", providerName: "Dos", model: "modelo-b", available: true },
    ];
    page.dispatchEvent(new page.MessageEvent("message", { data: { type: "selection", pairs, selected: pairs[0] } }));
    const model = page.document.querySelector("#model")!;
    expect(model.textContent).toContain("modelo-a");
    expect(model.textContent).not.toContain("modelo-b");
    const provider = page.document.querySelector("#provider") as HTMLSelectElement;
    provider.value = "dos";
    provider.dispatchEvent(new page.Event("change"));
    expect(model.textContent).toContain("modelo-b");
    expect(model.textContent).not.toContain("modelo-a");
  } finally { await page.happyDOM.close(); }
});
