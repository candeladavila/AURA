import type * as vscode from "vscode";
import type { ProviderItem } from "./providerItem";
import type { ProvidersViewHost } from "./providersView";

type VscodeApi = typeof vscode;

/** Adaptador fino entre la vista de proveedores y la API real de VS Code. */
export function createProvidersViewHost(_api: VscodeApi): ProvidersViewHost & { toTreeItem(item: ProviderItem): vscode.TreeItem } {
  return { toTreeItem: () => undefined } as unknown as ProvidersViewHost & { toTreeItem(item: ProviderItem): vscode.TreeItem };
}
