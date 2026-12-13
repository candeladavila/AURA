import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { renderHome, registerHomeView } from "./homeView";

it("declara oculta la vista antigua de proveedores para dejar un único panel", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const view = manifest.contributes.views.aura.find((item: { id: string }) => item.id === "aura.providers");
  expect(view.when).toBe("false");
});

it("incluye la navegación solicitada en Inicio", () => {
  const html = renderHome([]);
  expect(html).toContain('Navegación de AURA');
  expect(html).toContain('data-page="providers"');
  expect(html).toContain('data-page="history"');
});

it("la primera pantalla explica los tres primeros pasos además de permitir continuar sin cuenta", async () => {
  let resolver: { resolveWebviewView(view: unknown): void } | undefined;
  const api = { window: { registerWebviewViewProvider: (_id: string, value: typeof resolver) => { resolver = value; return { dispose() {} }; } } };
  registerHomeView(api as never, { listProviders: async () => [], listChats: () => [], onChanged: () => ({ dispose() {} }), isSignedIn: async () => false });
  const webview = { options: {}, html: "", onDidReceiveMessage() {} };
  resolver?.resolveWebviewView({ webview, visible: true, onDidChangeVisibility() {}, onDidDispose() {} });
  await vi.waitFor(() => expect(webview.html).toContain("Primeros pasos"));
  expect(webview.html).toContain("Configurar proveedor");
  expect(webview.html).toContain("Comprobar conexión");
  expect(webview.html).toContain("Iniciar conversación");
  expect(webview.html).toContain("Continuar sin cuenta");
});
