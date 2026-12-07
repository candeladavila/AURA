import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { afterEach, expect, it } from "vitest";
import { conversationHtml } from "./conversationHtml";

let window: Window | undefined;

afterEach(async () => {
  await window?.happyDOM.close();
  window = undefined;
});

/** Carga la página de la conversación con una API de VS Code simulada y devuelve cómo recibir mensajes. */
async function load() {
  const { Window } = await import("happy-dom");
  const page = new Window();
  window = page;
  const parsed = new page.DOMParser().parseFromString(conversationHtml("nonce-de-prueba"), "text/html");
  const script = parsed.querySelector("script")?.textContent ?? "";
  parsed.querySelectorAll("script").forEach((element) => element.remove());
  page.document.head.innerHTML = parsed.head.innerHTML;
  page.document.body.innerHTML = parsed.body.innerHTML;
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {} }));
  return {
    messages: () => [...page.document.getElementById("messages")?.children ?? []],
    receive: (data: unknown) => { page.dispatchEvent(new page.MessageEvent("message", { data })); },
  };
}

const notice = "No se pudo optimizar el prompt; se ha enviado sin optimizar.";

it("HU05-T05: muestra el aviso O-01 junto a la respuesta", async () => {
  const page = await load();
  page.receive({ type: "reply", text: "Respuesta", notice });

  expect(page.messages().map((element) => [element.className, element.textContent])).toEqual([
    ["optimization-notice", notice],
    ["assistant", "Respuesta"],
  ]);
});

it("HU05-T05: no muestra aviso si el prompt se optimizó o no hacía falta", async () => {
  const page = await load();
  page.receive({ type: "reply", text: "Respuesta" });

  expect(page.messages().map((element) => element.className)).toEqual(["assistant"]);
});
