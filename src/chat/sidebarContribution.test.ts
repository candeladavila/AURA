import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("chat lateral de AURA", () => {
  it("ofrece el chat como vista web en el contenedor de AURA", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8")) as {
      contributes: { views: { aura: Array<{ id: string; type?: string }> } };
    };

    expect(manifest.contributes.views.aura).toContainEqual(
      expect.objectContaining({ id: "aura.chat", type: "webview" }),
    );
  });
});
