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

it("representa párrafos, listas, énfasis, enlaces y código con sus saltos", async () => {
  const message = await reply("Hola **mundo** y *equipo*.\n\n- Uno\n- Dos\n\n[Documentación](https://example.com)\n\n```ts\nconst x = 1;\n  x++;\n```");
  expect(message.querySelector("strong")?.textContent).toBe("mundo");
  expect(message.querySelector("em")?.textContent).toBe("equipo");
  expect([...message.querySelectorAll("li")].map((item) => item.textContent)).toEqual(["Uno", "Dos"]);
  expect(message.querySelector("a")?.getAttribute("href")).toBe("https://example.com/");
  expect(message.querySelector("pre code")?.textContent).toBe("const x = 1;\n  x++;\n");
});

it("trata HTML y enlaces peligrosos como datos sin ejecución", async () => {
  const message = await reply('<img src=x onerror=alert(1)> [ataque](javascript:alert(1)) [comando](command:workbench.action.reloadWindow)');
  expect(message.querySelector("img, script, iframe")).toBeNull();
  expect(message.textContent).toContain("<img src=x onerror=alert(1)>");
  expect(message.querySelectorAll("a")).toHaveLength(0);
});

it("permite alcanzar con el teclado los bloques de código largos", async () => {
  const message = await reply("```\n" + "codigo".repeat(100) + "\n```");
  const block = message.querySelector("pre");
  expect(block?.getAttribute("tabindex")).toBe("0");
  expect(block?.getAttribute("aria-label")).toBe("Bloque de código desplazable");
});

it("representa encabezados, separadores y citas con listas sin mostrar sus marcadores", async () => {
  const message = await reply("### Un título\n\n---\n\n> **Lista:**\n> 1. Uno\n> 2. Dos\n\n#### Otra sección");
  expect(message.querySelector("h3")?.textContent).toBe("Un título");
  expect(message.querySelector("h4")?.textContent).toBe("Otra sección");
  expect(message.querySelector("hr")).not.toBeNull();
  expect(message.querySelector("blockquote strong")?.textContent).toBe("Lista:");
  expect([...message.querySelectorAll("blockquote li")].map((item) => item.textContent)).toEqual(["Uno", "Dos"]);
});
