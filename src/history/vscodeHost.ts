import type * as vscode from "vscode";
import type { HistoryItem } from "./historyItem";
import { historyViewId, type HistoryViewHost } from "./historyView";

/**
 * Adaptador fino entre la vista del historial y la API real de VS Code. Recibe la API como
 * parámetro porque el módulo `vscode` solo existe dentro del editor; lo prueban las pruebas de
 * integración (`npm run test:integration`).
 */
export function createHistoryViewHost(api: typeof vscode): HistoryViewHost & { toTreeItem(item: HistoryItem): vscode.TreeItem } {
  return {
    createTreeView: (viewId, options) =>
      api.window.createTreeView(viewId, options as vscode.TreeViewOptions<HistoryItem>),
    registerCommand: (command, callback) => api.commands.registerCommand(command, callback),
    setContext: (key, value) => api.commands.executeCommand("setContext", key, value),
    withViewProgress: (task) => api.window.withProgress({ location: { viewId: historyViewId } }, task),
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
    ui: {
      createQuickPick: () => api.window.createQuickPick(),
      backButton: api.QuickInputButtons.Back,
      showWarningMessage: (message, options, ...items) => api.window.showWarningMessage(message, options, ...items),
      showInformationMessage: (message) => api.window.showInformationMessage(message),
      showErrorMessage: (message) => api.window.showErrorMessage(message),
    },
  };
}
