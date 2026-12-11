const { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join, relative, resolve } = require("node:path");
const { execFileSync } = require("node:child_process");

/** En Windows npm es un archivo .cmd y necesita el intérprete de comandos. */
function npmInvocation(platform, comspec) {
  return platform === "win32"
    ? { file: comspec || "cmd.exe", args: ["/d", "/s", "/c", "npm.cmd ls --omit=dev --all --parseable"] }
    : { file: "npm", args: ["ls", "--omit=dev", "--all", "--parseable"] };
}

/** Prepara manifiestos independientes para que 1.105 nunca procese la contribución experimental. */
function manifests(source) {
  const legacy = structuredClone(source);
  const modern = structuredClone(source);
  legacy.engines.vscode = "^1.95.0";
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
function prepare(source, destination, dependencies) {
  const sourceManifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
  const variants = manifests(sourceManifest);
  const command = npmInvocation(process.platform, process.env.ComSpec);
  const paths = dependencies ?? execFileSync(command.file, command.args, { cwd: source, encoding: "utf8" })
    .trim().split(/\r?\n/).slice(1);
  for (const [index, name] of ["legacy", "modern"].entries()) {
    const target = join(destination, name);
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    for (const directory of ["out", "resources"]) {
      cpSync(join(source, directory), join(target, directory), { recursive: true, dereference: true });
    }
    for (const path of paths) {
      const location = relative(resolve(source), resolve(path));
      if (!location.startsWith(`node_modules${require("node:path").sep}`)) throw new Error("Dependencia fuera de node_modules");
      const output = join(target, location);
      mkdirSync(require("node:path").dirname(output), { recursive: true });
      cpSync(path, output, { recursive: true, dereference: true });
    }
    writeFileSync(join(target, "package.json"), `${JSON.stringify(variants[index], null, 2)}\n`);
  }
}

if (require.main === module) prepare(process.cwd(), join(process.cwd(), "dist", "extension-variants"));
module.exports = { manifests, prepare, npmInvocation };
