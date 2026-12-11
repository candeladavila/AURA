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

module.exports = { manifests };
