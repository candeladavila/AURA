import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { afterEach, beforeEach, expect, it } from "vitest";
import { activate, deactivate } from "../extension";
import { openConversation } from "./conversationView";

const requestId = "9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90";
const marker = (number: number) => `<SECRET_${requestId}_${number}>`;
const report = {
  requestId,
  recoverableUntil: "2027-01-01T15:30:00.000Z",
  detections: [
    { type: "aws-access-key-id", typeLabel: "ID de clave de acceso de AWS", location: { line: 2, column: 19 }, marker: marker(1) },
    { type: "generic-quoted-assignment", typeLabel: "Secreto asignado entre comillas", location: { line: 3, column: 16 }, marker: marker(2) },
    { type: "github-token", typeLabel: "Token de GitHub", location: { line: 5, column: 8 }, marker: marker(3) },
  ],
};

const originalTimeZone = process.env.TZ;
let directory: string;
let window: Window | undefined;

beforeEach(async () => {
  process.env.TZ = "Europe/Madrid";
  directory = await mkdtemp(join(tmpdir(), "aura-alerta-"));
});

afterEach(async () => {
  await window?.happyDOM.close();
  window = undefined;
  await deactivate();
  await rm(directory, { recursive: true, force: true });
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
});

/** Abre la conversación, carga su página y ejecuta su script con una API de VS Code simulada. */
async function load() {
  const history = await activate({
    globalStorageUri: { fsPath: directory },
    secrets: { get: async () => undefined, store: async () => {}, delete: async () => {} },
  });
  const webview = { html: "", postMessage: async () => true, onDidReceiveMessage: () => ({ dispose() {} }) };
  await openConversation({
    history, model: "modelo-simulado", webview,
    provider: { id: "simulado", chatCompletionsUrl: "https://proveedor.invalid/chat" },
    credentials: { getApiKey: async () => undefined },
  });
  const { Window } = await import("happy-dom");
  const page = new Window();
  window = page;
  const parsed = new page.DOMParser().parseFromString(webview.html, "text/html");
  const script = parsed.querySelector("script")?.textContent ?? "";
  parsed.querySelectorAll("script").forEach((element) => element.remove());
  page.document.head.innerHTML = parsed.head.innerHTML;
  page.document.body.innerHTML = parsed.body.innerHTML;
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {} }));
  const prompt = page.document.getElementById("prompt") as unknown as { value: string };
  return {
    document: page.document,
    send(text: string) {
      prompt.value = text;
      page.document.getElementById("form")?.dispatchEvent(new page.Event("submit", { cancelable: true }));
    },
    receive(data: unknown) { page.dispatchEvent(new page.MessageEvent("message", { data })); },
  };
}

it("HU10-T04: muestra la alerta cerrada entre el mensaje del usuario y la respuesta", async () => {
  const page = await load();
  page.send("Revisa esta configuración");
  page.receive({ type: "reply", text: "Usa variables de entorno.", report });

  const messages = [...page.document.getElementById("messages")?.children ?? []];
  expect(messages.map((element) => element.tagName)).toEqual(["P", "DETAILS", "P"]);
  const alert = messages[1];
  expect(alert?.hasAttribute("open")).toBe(false);
  expect(alert?.querySelector("summary")?.textContent?.trim()).toBe("AURA ocultó 3 datos sensibles antes de enviar");
  expect([...alert?.querySelectorAll("th") ?? []].map((cell) => cell.textContent)).toEqual(["Tipo", "Ubicación", "Marcador"]);
  const rows = [...alert?.querySelectorAll("tbody tr") ?? []].map((row) =>
    [...row.querySelectorAll("td")].map((cell) => [cell.textContent, cell.getAttribute("title")]));
  expect(rows).toEqual([
    [["ID de clave de acceso de AWS", null], ["Línea 2, columna 19", null], ["[SECRET_1]", marker(1)]],
    [["Secreto asignado entre comillas", null], ["Línea 3, columna 16", null], ["[SECRET_2]", marker(2)]],
    [["Token de GitHub", null], ["Línea 5, columna 8", null], ["[SECRET_3]", marker(3)]],
  ]);
  expect(alert?.textContent).toContain("Podrás ver los valores originales en este chat hasta el 1 ene 2027, 16:30.");
  expect(messages[2]?.textContent).toBe("Usa variables de entorno.");
});

it("HU10-T04: resume en singular una sola detección", async () => {
  const page = await load();
  page.receive({ type: "reply", text: "Respuesta", report: { ...report, detections: report.detections.slice(0, 1) } });

  const alert = page.document.querySelector("#messages details");
  expect(alert?.querySelector("summary")?.textContent?.trim()).toBe("AURA ocultó 1 dato sensible antes de enviar");
  expect(alert?.querySelectorAll("tbody tr")).toHaveLength(1);
});

it("HU10-T04: no muestra alerta si la respuesta no trae detecciones", async () => {
  const page = await load();
  page.receive({ type: "reply", text: "Sin informe" });
  page.receive({ type: "reply", text: "Informe vacío", report: { ...report, detections: [] } });

  const messages = [...page.document.getElementById("messages")?.children ?? []];
  expect(messages.map((element) => element.textContent)).toEqual(["Sin informe", "Informe vacío"]);
});
