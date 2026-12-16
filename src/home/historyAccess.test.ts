import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { renderHome } from "./homeView";
import { maskSecrets } from "../masking/mask-secrets";

it("ofrece abrir la vista de historial implementada desde Inicio", () => {
  const html = renderHome([]);
  expect(html).toContain('data-command="aura.history.focus"');
  expect(html).not.toContain('La vista para recuperar conversaciones anteriores aún no está disponible.');
});

it("mantiene el historial nativo fuera del panel de Inicio", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  expect(manifest.contributes.views.auraHistory).toEqual(expect.arrayContaining([expect.objectContaining({ id: "aura.history" })]));
  expect(manifest.contributes.views.aura).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: "aura.history" })]));
});

it("muestra cinco chats en Inicio y abre el Historial de conversaciones con Mostrar más", async () => {
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  try {
    const chats = Array.from({ length: 6 }, (_, index) => ({
      id: String(index),
      title: maskSecrets("Conversación " + index),
      lastActivityAt: new Date(2026, 11, 15 - index),
    }));
    page.document.write(renderHome([], chats));
    const posted: unknown[] = [];
    new Function("window", "document", "acquireVsCodeApi", page.document.querySelector("script")?.textContent ?? "")(
      page, page.document, () => ({ postMessage: (message: unknown) => posted.push(message) }),
    );
    const home = page.document.querySelector('[data-screen="home"]')!;
    const history = page.document.querySelector('[data-screen="history"]')!;
    expect(home.querySelectorAll(".chat-open")).toHaveLength(5);
    const show = [...home.querySelectorAll("button")].find((button) => button.textContent === "Mostrar más");
    expect(show).toBeDefined();
    show?.dispatchEvent(new page.MouseEvent("click", { bubbles: true }));
    expect(posted).toContainEqual({ page: "history" });
    expect(home.hasAttribute("hidden")).toBe(true);
    expect(history.hasAttribute("hidden")).toBe(false);
    expect(history.querySelectorAll(".chat-open")).toHaveLength(6);
    const row = history.querySelector(".chat-open")!;
    row.dispatchEvent(new page.KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true }));
    expect(page.document.querySelector('[role="menu"]')?.hasAttribute("hidden")).toBe(false);
    expect(page.document.activeElement?.textContent).toBe("Renombrar");
    page.document.activeElement?.dispatchEvent(new page.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(page.document.querySelector('[role="menu"]')?.hasAttribute("hidden")).toBe(true);
    expect(page.document.activeElement).toBe(row);
  } finally { await page.happyDOM.close(); }
});
