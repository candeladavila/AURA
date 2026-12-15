import { expect, it } from "vitest";
import type { HTMLButtonElement, HTMLElement, HTMLTextAreaElement } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

async function withChat(run: (view: {
  document: Awaited<ReturnType<typeof load>>["document"];
  receive(data: unknown): void;
  posted: unknown[];
  input(prompt: HTMLTextAreaElement): void;
}) => void) {
  const page = await load();
  try {
    const posted: unknown[] = [];
    const script = page.document.querySelector("script")?.textContent ?? "";
    new Function("window", "document", "acquireVsCodeApi", script)(
      page, page.document, () => ({ postMessage: (message: unknown) => posted.push(message) }),
    );
    run({
      document: page.document,
      posted,
      receive: (data) => { page.dispatchEvent(new page.MessageEvent("message", { data })); },
      input: (prompt) => { prompt.dispatchEvent(new page.Event("input")); },
    });
  } finally { await page.happyDOM.close(); }
}

async function load() {
  const { Window } = await import("happy-dom");
  const page = new Window({ settings: { enableJavaScriptEvaluation: false } });
  page.document.write(conversationHtml("test"));
  return page;
}

it("abre un chat guardado desde su título y muestra sus mensajes en el panel", async () => {
  await withChat(({ document, receive, posted }) => {
    receive({ type: "chatHistory", chats: [{ id: "local", title: "Conversación de prueba", lastActivityAt: "2026-12-15T12:00:00Z" }] });
    const chat = document.querySelector<HTMLButtonElement>("#chat-history button");
    expect(chat?.textContent).toContain("Conversación de prueba");
    chat?.click();
    expect(posted).toContainEqual({ type: "openChat", chatId: "local" });
    receive({ type: "chatRestored", messages: [
      { role: "user", text: "Mi pregunta" },
      { role: "assistant", text: "**Mi respuesta**" },
    ] });
    expect(document.querySelector<HTMLElement>("#chat-history")?.hidden).toBe(true);
    expect(document.querySelector(".user")?.textContent).toBe("Mi pregunta");
    expect(document.querySelector(".assistant strong")?.textContent).toBe("Mi respuesta");
    document.querySelector<HTMLButtonElement>("#show-chat-history")?.click();
    expect(posted).toContainEqual({ type: "showChatHistory" });
  });
});

it("amplía y reduce la altura del campo según el texto", async () => {
  await withChat(({ document, input }) => {
    const prompt = document.querySelector<HTMLTextAreaElement>("#prompt")!;
    let height = 28;
    Object.defineProperty(prompt, "scrollHeight", { get: () => height });
    input(prompt);
    expect(prompt.style.height).toBe("28px");
    prompt.value = "Texto largo que ocupa varias líneas";
    height = 92;
    input(prompt);
    expect(prompt.style.height).toBe("92px");
    prompt.value = "";
    height = 28;
    input(prompt);
    expect(prompt.style.height).toBe("28px");
  });
});

it("envía las acciones de renombrar y eliminar sobre el chat elegido", async () => {
  await withChat(({ document, receive, posted }) => {
    receive({ type: "chatHistory", canManage: true, chats: [{ id: "local", title: "Chat guardado", lastActivityAt: "2026-12-15T12:00:00Z" }] });
    const buttons = [...document.querySelectorAll<HTMLButtonElement>("#chat-history button")];
    buttons.find((button) => button.textContent === "Renombrar")?.click();
    buttons.find((button) => button.textContent === "Eliminar")?.click();
    expect(posted).toContainEqual({ type: "renameChat", chatId: "local" });
    expect(posted).toContainEqual({ type: "deleteChat", chatId: "local" });
  });
});
