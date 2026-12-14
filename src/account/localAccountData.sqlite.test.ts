import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activate, deactivate } from "../extension";
import { deleteAccount, type AccountUi } from "./accountCommands";
import { deleteLocalAccountData, localAccountDataOf } from "./localAccountData";

// Revisión de la #204: la baja borra el historial de peticiones real de SQLite (HU11-T02), no un sustituto.
let directory: string;
let context: Parameters<typeof activate>[0];

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-account-deletion-"));
  const storedSecrets = new Map<string, string>();
  context = {
    globalStorageUri: { fsPath: directory },
    secrets: {
      get: async (key: string) => storedSecrets.get(key),
      store: async (key: string, value: string) => { storedSecrets.set(key, value); },
      delete: async (key: string) => { storedSecrets.delete(key); },
    },
  };
});

afterEach(async () => {
  try {
    await deactivate();
  } finally {
    vi.restoreAllMocks();
    await rm(directory, { recursive: true, force: true });
  }
});

it("tras la baja, la petición guardada en SQLite desaparece del historial (HU06-T05)", async () => {
  const history = await activate(context);
  const chat = await history.createChat("Chat de la cuenta");
  await history.recordRequest({
    id: "peticion-1", chatId: chat.id, sentAt: Date.now(), pair: { providerId: "simulado", model: "modelo" },
    tokens: { input: 1, output: 1, total: 2 },
  }, []);
  expect(await history.listRequests()).toHaveLength(1);
  const deleteAllRequests = vi.spyOn(history, "deleteAllRequests");
  const ui: AccountUi = {
    input: async () => "contraseña-inventada-segura",
    confirm: async () => true,
    errorWithAction: async () => false,
    info: vi.fn(),
    error: vi.fn(),
  };
  const session = { register: vi.fn(), login: vi.fn(), logout: vi.fn(), deleteAccount: vi.fn(async () => true) };

  await deleteAccount(session, ui, () => deleteLocalAccountData(localAccountDataOf(history)));

  expect(deleteAllRequests).toHaveBeenCalledOnce();
  expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
  await deactivate();
  const reopened = await activate(context);
  expect(await reopened.listRequests()).toEqual([]);
  expect(reopened.listChats()).toEqual([]);
});
