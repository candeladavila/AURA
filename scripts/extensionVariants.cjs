const { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

/** Prepara manifiestos independientes para que 1.105 nunca procese la contribución experimental. */
function manifests(source) {
  const legacy = structuredClone(source);
  const modern = structuredClone(source);
  delete legacy.contributes.viewsContainers.secondarySidebar;
  delete legacy.contributes.views.auraChatContainer;
  for (const view of legacy.contributes.views.aura) if (view.id === "aura.chat") delete view.when;
  modern.engines.vscode = "^1.106.0";
  modern.contributes.views.aura = modern.contributes.views.aura.filter((view) => view.id !== "aura.chat");
  modern.contributes.viewsContainers.secondarySidebar = [{ id: "auraChatContainer", title: "AURA", icon: "resources/aura.svg" }];
  modern.contributes.views.auraChatContainer = [{ type: "webview", id: "aura.chatRight", name: "Chat" }];
  return [legacy, modern];
}

/** Construye carpetas autocontenidas sin tocar la instalación de desarrollo. */
function prepare(source, destination) {
  const sourceManifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
  const variants = manifests(sourceManifest);
  for (const [index, name] of ["legacy", "modern"].entries()) {
    const target = join(destination, name);
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    for (const directory of ["out", "resources", "node_modules"]) {
      cpSync(join(source, directory), join(target, directory), { recursive: true, dereference: true });
    }
    writeFileSync(join(target, "package.json"), `${JSON.stringify(variants[index], null, 2)}\n`);
  }
}

if (require.main === module) prepare(process.cwd(), join(process.cwd(), "dist", "extension-variants"));
module.exports = { manifests, prepare };
