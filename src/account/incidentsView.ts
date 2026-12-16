import type * as vscode from "vscode";
import { detectionTypeLabel } from "../chat/detectionReport";
import type { SecretIncident } from "../persistence/incidentQueue";
import { AccountApiError, type IncidentRange } from "./accountClient";

type VsCode = Pick<typeof vscode, "commands" | "window" | "EventEmitter" | "TreeItem" | "TreeItemCollapsibleState">;
interface IncidentViewDeps {
  read(range?: IncidentRange): Promise<SecretIncident[] | undefined>;
  onSessionChanged(listener: () => void): vscode.Disposable;
}

const viewId = "aura.incidents";
const dateTime = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });
const loginMessage = "Inicia sesión en AURA para ver tus incidencias de secretos.";

function localDayRange(value: string): IncidentRange | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const calendarDay = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(calendarDay.getTime()) || calendarDay.toISOString().slice(0, 10) !== value) return undefined;
  const from = new Date(value + "T00:00:00");
  const to = new Date(from);
  to.setHours(24, 0, 0, 0);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function registerIncidentsView(api: VsCode, deps: IncidentViewDeps): vscode.Disposable[] {
  const changes = new api.EventEmitter<void>();
  let date: { label: string; range: IncidentRange } | undefined;
  let revision = 0;
  let sessionRevision = 0;
  const refresh = () => { revision++; changes.fire(); };
  const tree = api.window.createTreeView(viewId, {
    treeDataProvider: {
      onDidChangeTreeData: changes.event,
      getTreeItem: (row: vscode.TreeItem) => row,
      async getChildren(parent?: vscode.TreeItem) {
        if (parent) return [];
        const request = ++revision;
        try {
          const incidents = await deps.read(date?.range);
          if (request !== revision) return [];
          if (!incidents) {
            tree.message = loginMessage;
            return [];
          }
          tree.message = date
            ? incidents.length ? "Fecha: " + date.label : "No hay incidencias de secretos el " + date.label + "."
            : incidents.length ? "" : "Todavía no hay incidencias de secretos.";
          return incidents.map(({ credentialType, detectedAt }) => {
            const row = new api.TreeItem(detectionTypeLabel(credentialType) ?? "Credencial detectada", api.TreeItemCollapsibleState.None);
            row.description = dateTime.format(new Date(detectedAt));
            row.accessibilityInformation = { label: row.label + ", " + row.description };
            return row;
          });
        } catch (error) {
          if (request === revision) {
            tree.message = error instanceof AccountApiError && error.status === 401
              ? loginMessage : "No se pudieron cargar las incidencias de secretos. Pulsa Actualizar para reintentar.";
          }
          return [];
        }
      },
    },
  });
  return [
    changes, tree,
    tree.onDidChangeVisibility(({ visible }) => { if (visible) refresh(); }),
    deps.onSessionChanged(() => { sessionRevision++; date = undefined; tree.message = ""; refresh(); }),
    api.commands.registerCommand("aura.incidents.open", () => api.commands.executeCommand(viewId + ".focus")),
    api.commands.registerCommand("aura.incidents.refresh", refresh),
    api.commands.registerCommand("aura.incidents.filter", async () => {
      const session = sessionRevision;
      const label = await api.window.showInputBox({
        title: "Filtrar incidencias de secretos por fecha",
        prompt: "Introduce un día local en formato AAAA-MM-DD.",
        ...(date ? { value: date.label } : {}),
        validateInput: (value) => localDayRange(value.trim()) ? undefined : "Introduce una fecha válida en formato AAAA-MM-DD.",
      });
      if (label === undefined || session !== sessionRevision) return;
      const range = localDayRange(label.trim());
      if (!range) return;
      date = { label: label.trim(), range };
      refresh();
    }),
    api.commands.registerCommand("aura.incidents.clearFilter", () => { date = undefined; refresh(); }),
  ];
}
