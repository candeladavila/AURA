import { afterEach, expect, it } from "vitest";
import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

let page: Window | undefined;
afterEach(async () => { await page?.happyDOM.close(); page = undefined; });

async function reply(text: string) {
  const { Window } = await import("happy-dom");
  page = new Window();
  const doc = new page.DOMParser().parseFromString(conversationHtml("test"), "text/html");
  const script = doc.querySelector("script")?.textContent ?? "";
  doc.querySelector("script")?.remove();
  page.document.head.innerHTML = doc.head.innerHTML;
  page.document.body.innerHTML = doc.body.innerHTML;
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {} }));
  page.dispatchEvent(new page.MessageEvent("message", { data: { type: "reply", text } }));
  return page.document.querySelector(".assistant")!;
}

it("conserva visualmente los saltos en respuestas de texto plano", async () => {
  const message = await reply("primera línea\nsegunda línea");
  expect(message.textContent).toBe("primera línea\nsegunda línea");
  expect(page!.getComputedStyle(message).whiteSpace).toBe("pre-wrap");
});

it("reconoce un bloque de código delimitado por virgulillas", async () => {
  const message = await reply("~~~js\nconst ejemplo = 1\n~~~");
  expect(message.querySelector("pre code")?.textContent).toBe("const ejemplo = 1\n");
});

it("conserva líneas que empiezan por el delimitador pero no lo cierran", async () => {
  const message = await reply("```\n```js\nconst ejemplo = 1\n```   ");
  expect(message.querySelector("pre code")?.textContent).toBe("```js\nconst ejemplo = 1\n");
});
