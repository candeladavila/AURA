import type * as vscode from "vscode";
import type { ProviderItem } from "./providerItem";
import { providersViewId, type ProvidersViewHost } from "./providersView";

type VscodeApi = typeof vscode;

/**
 * Adaptador fino entre la vista de proveedores y la API real de VS Code. Recibe la API como
 * parámetro porque el módulo `vscode` solo existe dentro del editor; lo prueban las pruebas de
 * integración (`npm run test:integration`).
 */
export function createProvidersViewHost(api: VscodeApi): ProvidersViewHost & { toTreeItem(item: ProviderItem): vscode.TreeItem } {
  return {
    createTreeView: (viewId, options) =>
      api.window.createTreeView(viewId, options as vscode.TreeViewOptions<ProviderItem>),
    registerCommand: (command, callback) => api.commands.registerCommand(command, callback),
    setContext: (key, value) => api.commands.executeCommand("setContext", key, value),
    withViewProgress: (task) => api.window.withProgress({ location: { viewId: providersViewId } }, task),
    toTreeItem: (item) => {
      const treeItem = new api.TreeItem(item.label, api.TreeItemCollapsibleState.None);
      treeItem.id = item.id;
      treeItem.description = item.description;
      treeItem.tooltip = item.tooltip;
      treeItem.iconPath = new api.ThemeIcon(item.icon);
      treeItem.contextValue = item.contextValue;
      treeItem.accessibilityInformation = { label: item.accessibilityLabel };
      return treeItem;
    },
    flowUi: {
      createQuickPick: () => api.window.createQuickPick(),
      createInputBox: () => api.window.createInputBox(),
      backButton: api.QuickInputButtons.Back,
      showInformationMessage: (message) => api.window.showInformationMessage(message),
      showErrorMessage: (message, ...actions) => api.window.showErrorMessage(message, ...actions),
      showWarningMessage: (message, options, ...items) => api.window.showWarningMessage(message, options, ...items),
      withProgress: (title, task) => api.window.withProgress({ location: api.ProgressLocation.Notification, title }, task),
    },
  };
}
