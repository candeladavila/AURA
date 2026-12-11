import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const requireVariant = createRequire(__filename);

describe("chat lateral de AURA", () => {
  it("genera manifiestos separados para VS Code antiguo y moderno", () => {
    expect(existsSync("scripts/extensionVariants.cjs")).toBe(true);
    if (!existsSync("scripts/extensionVariants.cjs")) return;
    const make = requireVariant("../../scripts/extensionVariants.cjs") as {
      manifests: (value: unknown) => Array<{
      contributes: {
        viewsContainers: { secondarySidebar?: Array<{ id: string }> };
        views: Record<string, Array<{ id: string; type?: string; when?: string }>>;
      };
      engines: { vscode: string };
      }>;
    };
    const [legacy, modern] = make.manifests(JSON.parse(readFileSync("package.json", "utf8")));
    expect(legacy?.contributes.viewsContainers.secondarySidebar).toBeUndefined();
    expect(legacy?.contributes.views.aura).toContainEqual(expect.objectContaining({ id: "aura.chat" }));
    expect(modern?.engines.vscode).toBe("^1.106.0");
    expect(modern?.contributes.viewsContainers.secondarySidebar).toContainEqual(
      expect.objectContaining({ id: "auraChatContainer" }),
    );
    expect(modern?.contributes.views["auraChatContainer"]).toContainEqual(
      expect.objectContaining({ id: "aura.chatRight", type: "webview" }),
    );
    expect(modern?.contributes.views.aura).not.toContainEqual(expect.objectContaining({ id: "aura.chat" }));
  });
});
