import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
    const source = JSON.parse(readFileSync("package.json", "utf8"));
    expect(source.contributes.viewsContainers.secondarySidebar).toBeUndefined();
    const [legacy, modern] = make.manifests(source);
    expect(legacy?.engines.vscode).toBe("^1.95.0");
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

it("prepara dos extensiones independientes con su código y recursos", () => {
  const variants = requireVariant("../../scripts/extensionVariants.cjs") as {
    prepare: (source: string, destination: string, dependencies?: string[]) => void;
  };
  expect(variants.prepare).toBeTypeOf("function");
  if (!variants.prepare) return;
  const root = mkdtempSync(join(tmpdir(), "aura-variants-"));
  try {
    writeFileSync(join(root, "package.json"), readFileSync("package.json"));
    for (const dir of ["out", "resources", "node_modules"]) {
      mkdirSync(join(root, dir));
      writeFileSync(join(root, dir, "example"), "contenido");
    }
    mkdirSync(join(root, "node_modules", "runtime"));
    writeFileSync(join(root, "node_modules", "runtime", "package.json"), "{}");
    const destination = join(root, "dist");
    variants.prepare(root, destination, [join(root, "node_modules", "runtime")]);
    for (const variant of ["legacy", "modern"]) {
      expect(existsSync(join(destination, variant, "package.json"))).toBe(true);
      expect(readFileSync(join(destination, variant, "out", "example"), "utf8")).toBe("contenido");
      expect(existsSync(join(destination, variant, "node_modules", "runtime", "package.json"))).toBe(true);
      expect(existsSync(join(destination, variant, "node_modules", "example"))).toBe(false);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

it("inicia la variante moderna por defecto al depurar AURA", () => {
  const launch = JSON.parse(readFileSync(".vscode/launch.json", "utf8")) as {
    configurations: Array<{ args: string[]; preLaunchTask?: string }>;
  };
  expect(launch.configurations[0]?.args).toContain("--extensionDevelopmentPath=${workspaceFolder}/dist/extension-variants/modern");
  expect(launch.configurations[0]?.preLaunchTask).toBe("npm: build:variants");
});

it("obtiene las dependencias en Windows mediante el intérprete de comandos", () => {
  const variants = requireVariant("../../scripts/extensionVariants.cjs") as {
    npmInvocation?: (platform: string, comspec?: string) => { file: string; args: string[] };
  };
  expect(variants.npmInvocation).toBeTypeOf("function");
  expect(variants.npmInvocation?.("win32", "cmd.exe")).toEqual({
    file: "cmd.exe", args: ["/d", "/s", "/c", "npm.cmd ls --omit=dev --all --parseable"],
  });
});
