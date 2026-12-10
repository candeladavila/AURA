import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("chat lateral de AURA", () => {
  it("ofrece el chat a la derecha y una alternativa en versiones anteriores", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8")) as {
      contributes: {
        viewsContainers: { secondarySidebar: Array<{ id: string }> };
        views: Record<string, Array<{ id: string; type?: string; when?: string }>>;
      };
    };
    expect(manifest.contributes.viewsContainers.secondarySidebar).toContainEqual(
      expect.objectContaining({ id: "aura.chatContainer" }),
    );
    expect(manifest.contributes.views["aura.chatContainer"]).toContainEqual(
      expect.objectContaining({ id: "aura.chatRight", type: "webview", when: "aura.secondarySidebar" }),
    );
    expect(manifest.contributes.views.aura).toContainEqual(
      expect.objectContaining({ id: "aura.chat", type: "webview", when: "!aura.secondarySidebar" }),
    );
  });
});
