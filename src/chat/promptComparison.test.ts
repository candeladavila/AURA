import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { afterEach, expect, it } from "vitest";
import { conversationHtml } from "./conversationHtml";

const marker = "<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>";
const original = `Revisa   esta configuración:\nAWS=${marker}`;
const optimized = `Revisa esta configuración:\nAWS=${marker}`;
const notice = "No se pudo optimizar el prompt; se ha enviado sin optimizar.";
const report = {
  requestId: "9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90",
  recoverableUntil: "2027-01-01T15:30:00.000Z",
  detections: [{ type: "aws-access-key-id", typeLabel: "ID de clave de acceso de AWS", location: { line: 2, column: 5 }, marker }],
};

let window: Window | undefined;

afterEach(async () => {
  await window?.happyDOM.close();
  window = undefined;
});

/** Carga la página de la conversación con una API de VS Code simulada. */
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
    document: page.document,
    messages: () => [...page.document.getElementById("messages")?.children ?? []],
    comparison: () => page.document.querySelector("#messages details.comparison"),
    receive: (data: unknown) => { page.dispatchEvent(new page.MessageEvent("message", { data })); },
  };
}

it("HU05-T04: muestra la comparación cerrada entre la alerta y la respuesta, con el original y el optimizado", async () => {
  const page = await load();

  page.receive({ type: "comparison", original, optimized });
  page.receive({ type: "reply", text: "Usa variables de entorno.", report });

  expect(page.messages().map((element) => [element.tagName, element.className])).toEqual([
    ["DETAILS", "alert"],
    ["DETAILS", "comparison"],
    ["P", "assistant"],
  ]);
  const comparison = page.comparison();
  expect(comparison?.hasAttribute("open")).toBe(false);
  expect(comparison?.querySelector("summary")?.textContent).toBe("AURA optimizó el prompt antes de enviarlo");
  expect([...comparison?.querySelectorAll("figure") ?? []].map((figure) =>
    [figure.querySelector("figcaption")?.textContent, figure.querySelector("pre")?.textContent])).toEqual([
    ["Original", original],
    ["Optimizado (enviado)", optimized],
  ]);
  expect(comparison?.querySelector("p")?.textContent).toBe("Los datos sensibles se muestran como marcadores.");
});

it("HU05-T04: deja el aviso O-01 justo después de la comparación", async () => {
  const page = await load();

  page.receive({ type: "comparison", original });
  page.receive({ type: "reply", text: "Respuesta", notice });

  expect(page.messages().map((element) => element.className)).toEqual(["comparison", "optimization-notice", "assistant"]);
});

it("HU05-T04: indica que el prompt se envió sin optimizar y muestra solo el prompt enviado", async () => {
  const page = await load();

  page.receive({ type: "comparison", original });
  page.receive({ type: "reply", text: "Respuesta" });

  const comparison = page.comparison();
  expect(comparison?.querySelector("summary")?.textContent).toBe("El prompt se envió sin optimizar");
  expect([...comparison?.querySelectorAll("figure") ?? []].map((figure) =>
    [figure.querySelector("figcaption")?.textContent, figure.querySelector("pre")?.textContent])).toEqual([
    ["Prompt enviado", original],
  ]);
  expect(comparison?.querySelector("p")?.textContent).toBe("Los datos sensibles se muestran como marcadores.");
});

it("HU05-T04: muestra el prompt como texto, sin interpretar HTML", async () => {
  const page = await load();
  const html = "<img src=x onerror=alert(1)> <b>negrita</b>";

  page.receive({ type: "comparison", original: html, optimized: html });
  page.receive({ type: "reply", text: "Respuesta" });

  const blocks = [...page.comparison()?.querySelectorAll("pre") ?? []];
  expect(blocks.map((block) => block.textContent)).toEqual([html, html]);
  expect(blocks.map((block) => block.children.length)).toEqual([0, 0]);
});

it("HU05-T04: sin comparación no añade nada, y cada comparación se usa en una sola respuesta", async () => {
  const page = await load();

  page.receive({ type: "comparison", original: "Hola" });
  page.receive({ type: "reply", text: "Primera" });
  page.receive({ type: "reply", text: "Segunda" });

  expect(page.messages().map((element) => [element.className, element.className === "comparison" ? "" : element.textContent]))
    .toEqual([["comparison", ""], ["assistant", "Primera"], ["assistant", "Segunda"]]);
});
