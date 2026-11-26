import { resolve } from "node:path";
import { runTests } from "@vscode/test-electron";

/**
 * Descarga VS Code y ejecuta las pruebas de integración dentro de él, con la extensión en modo
 * desarrollo, sin otras extensiones y con un perfil temporal. Por defecto usa la versión mínima
 * que admite la extensión; `VSCODE_TEST_VERSION` permite probar otra (por ejemplo `stable`).
 */
async function main(): Promise<void> {
  const extensionDevelopmentPath = resolve(__dirname, "../../..");
  const extensionTestsPath = resolve(__dirname, "./index");
  await runTests({
    version: process.env.VSCODE_TEST_VERSION ?? "1.95.0",
    extensionDevelopmentPath,
    extensionTestsPath,
    launchArgs: ["--disable-extensions", "--disable-workspace-trust", "--no-sandbox"],
  });
}

main().catch(() => {
  console.error("Las pruebas de integración han fallado.");
  process.exit(1);
});
