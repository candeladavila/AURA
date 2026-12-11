import type * as vscode from "vscode";

/** Accesos a funciones existentes; las vistas de gestión permanecen nativas. */
export function registerHomeView(api: typeof vscode): vscode.Disposable {
  const actions = [
    { label: "Abrir chat", command: "aura.chat.open", icon: "comment-discussion" },
    { label: "Gestionar proveedores", command: "aura.providers.focus", icon: "server" },
    { label: "Crear cuenta", command: "aura.account.create", icon: "account" },
    { label: "Iniciar sesión", command: "aura.account.login", icon: "sign-in" },
    { label: "Cerrar sesión", command: "aura.account.logout", icon: "sign-out" },
  ];
  return api.window.createTreeView("aura.home", {
    treeDataProvider: {
      getChildren: () => actions.map((action) => {
        const item = new api.TreeItem(action.label, api.TreeItemCollapsibleState.None);
        item.iconPath = new api.ThemeIcon(action.icon);
        item.command = { command: action.command, title: action.label };
        return item;
      }),
      getTreeItem: (item) => item,
    },
  });
}
