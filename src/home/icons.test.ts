import { expect, it } from "vitest";
import { renderHome } from "./homeView";
import type { Chat } from "../persistence/chatStore";

it("muestra iconos de escudo y conversación en lugar de símbolos de texto", () => {
  const chat = { title: "Chat de prueba", lastActivityAt: new Date("2026-01-01") } as Chat;
  const html = renderHome([], [chat]);
  expect(html).toContain('class="shield"');
  expect(html).toContain('class="chat-icon"');
  expect(html).not.toContain('♧');
  expect(html).not.toContain('▢');
});
