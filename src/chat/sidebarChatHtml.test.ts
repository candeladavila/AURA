import { expect, it } from "vitest";
import type { HTMLButtonElement, HTMLElement, HTMLTextAreaElement } from "happy-dom" with { "resolution-mode": "import" };
import { conversationHtml } from "./conversationHtml";

async function withChat(run: (view: {
  document: Awaited<ReturnType<typeof load>>["document"];
  receive(data: unknown): void;
  posted: unknown[];
  input(prompt: HTMLTextAreaElement): void;
  openMenu(button: HTMLButtonElement): void;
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
      openMenu: (button) => {
        button.dispatchEvent(new page.MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
      },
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

it("mantiene el logo visible y ofrece renombrar y eliminar solo en el menú contextual", async () => {
  await withChat(({ document, receive, posted, openMenu }) => {
    receive({ type: "chatHistory", canManage: true, chats: [{ id: "local", title: "Chat guardado", lastActivityAt: "2026-12-15T12:00:00Z" }] });
    const row = document.querySelector<HTMLButtonElement>("#chat-history button")!;
    const menu = document.querySelector<HTMLElement>('[role="menu"]');
    expect(menu?.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>("#empty-chat")?.hidden).toBe(false);
    expect(document.querySelector("#empty-chat svg")).not.toBeNull();
    expect(document.querySelector("#chat-history")?.textContent).not.toContain("Renombrar");
    openMenu(row);
    expect(menu?.hidden).toBe(false);
    menu?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.click();
    expect(posted).toContainEqual({ type: "renameChat", chatId: "local" });
    expect(menu?.hidden).toBe(true);
    openMenu(row);
    menu?.querySelector<HTMLButtonElement>('[role="menuitem"]:last-child')?.click();
    expect(posted).toContainEqual({ type: "deleteChat", chatId: "local" });
  });
});

it("muestra cinco chats y permite desplegar el resto cuando los hay", async () => {
  await withChat(({ document, receive }) => {
    const chats = Array.from({ length: 7 }, (_, index) => ({
      id: String(index),
      title: "Conversación " + (index + 1),
      lastActivityAt: new Date(2026, 11, 15 - index).toISOString(),
    }));
    receive({ type: "chatHistory", chats });
    const visibleChats = () => [...document.querySelectorAll("#saved-chats li:not([hidden])")];
    expect(visibleChats()).toHaveLength(5);
    expect(visibleChats().at(-1)?.textContent).toContain("Conversación 5");
    const more = document.querySelector<HTMLButtonElement>("#toggle-chat-history")!;
    expect(more.textContent).toBe("Ver más");
    expect(more.hidden).toBe(false);
    more.click();
    expect(visibleChats()).toHaveLength(7);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    more.click();
    expect(visibleChats()).toHaveLength(5);
    receive({ type: "chatHistory", chats: chats.slice(0, 5) });
    expect(more.hidden).toBe(true);
  });
});
