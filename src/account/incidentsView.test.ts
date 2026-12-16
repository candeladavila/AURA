import { expect, it, vi } from "vitest";
import * as accountViews from "./registerAccountCommands";
import type { IncidentRange } from "./accountClient";
import type { SecretIncident } from "../persistence/incidentQueue";
import { renderHome } from "../home/homeHtml";

const incident = { credentialType: "github-token", detectedAt: "2026-12-14T16:30:00.000Z" } as const;
type ReadIncidents = (range?: IncidentRange) => Promise<SecretIncident[] | undefined>;

function openView(read: ReadIncidents) {
  const commands = new Map<string, () => unknown>();
  const tree = { message: "", onDidChangeVisibility: () => ({ dispose() {} }), dispose() {} };
  let onSessionChanged = () => {};
  let provider!: { getChildren(): Promise<Array<{ label: string; description: string }>> };
  const input = vi.fn(async () => "2026-12-14");
  const treeChanged = vi.fn();
  const api = {
    EventEmitter: class { event = () => ({ dispose() {} }); fire() { treeChanged(); } dispose() {} },
    TreeItem: class { constructor(readonly label: string) {} },
    TreeItemCollapsibleState: { None: 0 },
    commands: {
      registerCommand: (id: string, handler: () => unknown) => { commands.set(id, handler); return { dispose() {} }; },
      executeCommand: vi.fn(),
    },
    window: {
      createTreeView: (_id: string, options: { treeDataProvider: typeof provider }) => {
        provider = options.treeDataProvider;
        return tree;
      },
      showInputBox: input,
    },
  };
  expect(typeof accountViews.registerIncidentsView).toBe("function");
  accountViews.registerIncidentsView(api as never, {
    read, onSessionChanged: (listener: () => void) => { onSessionChanged = listener; return { dispose() {} }; },
  });
  return { tree, commands, treeChanged, load: () => provider.getChildren(), changeSession: () => onSessionChanged() };
}

it("abre la vista desde Cuenta y muestra tipo, fecha y hora", async () => {
  expect(renderHome([], [], undefined, true, "account")).toContain('data-command="aura.incidents.open"');
  const { load } = openView(async () => [incident]);
  const [row] = await load();
  expect(row?.label).toMatch(/GitHub/i);
  expect(row?.description).toContain("2026");
  expect(row?.description).toMatch(/\d{1,2}:\d{2}/);
});

it("filtra por día local, distingue el vacío y permite quitar el filtro", async () => {
  const read = vi.fn<ReadIncidents>().mockResolvedValue([]);
  const { tree, commands, load } = openView(read);
  expect(await load()).toEqual([]);
  expect(tree.message).toMatch(/todavía no hay incidencias/i);
  await commands.get("aura.incidents.filter")?.();
  expect(await load()).toEqual([]);
  expect(read).toHaveBeenLastCalledWith({
    from: new Date(2026, 11, 14).toISOString(),
    to: new Date(2026, 11, 15).toISOString(),
  });
  expect(tree.message).toMatch(/no hay incidencias.*2026/i);
  commands.get("aura.incidents.clearFilter")?.();
  await load();
  expect(read).toHaveBeenLastCalledWith(undefined);
});

it("descarta la respuesta iniciada antes de un cambio de cuenta", async () => {
  let finish!: (value: SecretIncident[]) => void;
  const pending = new Promise<SecretIncident[]>((resolve) => { finish = resolve; });
  const read = vi.fn<ReadIncidents>().mockReturnValueOnce(pending).mockResolvedValueOnce(undefined);
  const { tree, load, changeSession } = openView(read);
  const stale = load();
  changeSession();
  expect(await load()).toEqual([]);
  finish([incident]);
  expect(await stale).toEqual([]);
  expect(tree.message).toMatch(/inicia sesión/i);
});

it("vacía el árbol de la cuenta anterior mientras carga la nueva sesión", async () => {
  let finish!: (value: SecretIncident[]) => void;
  const pending = new Promise<SecretIncident[]>((resolve) => { finish = resolve; });
  const read = vi.fn<ReadIncidents>().mockResolvedValueOnce([incident]).mockReturnValueOnce(pending);
  const { load, changeSession, treeChanged } = openView(read);

  expect((await load()).map(({ label }) => label)).toEqual(["Token de GitHub"]);
  changeSession();
  expect(treeChanged).toHaveBeenCalledOnce();
  expect(await Promise.race([load(), Promise.resolve("consulta pendiente")])).toEqual([]);

  finish([{ credentialType: "aws-access-key-id", detectedAt: "2026-12-15T10:00:00.000Z" }]);
  await vi.waitFor(() => expect(treeChanged).toHaveBeenCalledTimes(2));
  expect((await load()).map(({ label }) => label)).toEqual(["ID de clave de acceso de AWS"]);
});
