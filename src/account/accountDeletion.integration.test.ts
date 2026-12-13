import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatHistory } from "../chat/chatHistory";
import { SecretMapStore } from "../masking/secretMapStore";
import { ChatStore } from "../persistence/chatStore";
import { AccountClient, type HttpResponse, type Transport } from "./accountClient";
import { deleteAccount, type AccountUi } from "./accountCommands";
import { AccountSession, type SecretStorageLike } from "./accountSession";
import { deleteLocalAccountData } from "./localAccountData";

/**
 * Pruebas de integración de la baja de la cuenta en el equipo (HU06-T06): el comando, la sesión y el cliente reales,
 * con los chats en SQLite y los mapeos de secretos y la sesión en el mismo SecretStorage, como en VS Code. El backend
 * es un doble que cumple el contrato de `DELETE /auth/me` (docs/backend/api-cuentas.md), que prueba su propia suite.
 */

// Datos inventados: ni la contraseña ni el secreto corresponden a nada real.
const PASSWORD = "contraseña-inventada-segura";
const FAKE_SECRET = "AKIAFAKEFAKEFAKE1234";
const ORIGIN = "https://localhost:8443";
const SESSION_KEY = "aura.session";
const UNRELATED_KEY = "aura.otherExtensionData";

/** Backend de cuentas mínimo según el contrato: una cuenta, sus tokens y la baja. */
class FakeBackend {
  deleted = false;
  reachable = true;
  readonly tokens = new Set<string>();
  readonly requests: string[] = [];
  private issued = 0;

  readonly transport: Transport = async ({ method, url, headers, body }): Promise<HttpResponse> => {
    if (!this.reachable) throw new Error("connect ECONNREFUSED");
    this.requests.push(`${method} ${url.pathname}`);
    const bearer = headers.authorization?.replace(/^Bearer /, "");
    const payload = body === undefined ? {} : (JSON.parse(body) as Record<string, unknown>);
    if (method === "POST" && url.pathname === "/auth/login") {
      if (this.deleted || payload["password"] !== PASSWORD) {
        return { status: 401, body: { message: "Correo o contraseña incorrectos." } };
      }
      const token = `token-inventado-${++this.issued}`;
      this.tokens.add(token);
      return { status: 200, body: { token, expiresAt: "2099-01-01T00:00:00.000Z" } };
    }
    if (method === "DELETE" && url.pathname === "/auth/me") {
      if (bearer === undefined || !this.tokens.has(bearer)) return { status: 401, body: { message: "La sesión no es válida." } };
      if (payload["currentPassword"] !== PASSWORD) {
        return { status: 403, body: { message: "La contraseña actual no es correcta." } };
      }
      this.deleted = true;
      this.tokens.clear();
      return { status: 204, body: undefined };
    }
    return { status: 404, body: { message: "La ruta no existe." } };
  };
}

/** SecretStorage en memoria que puede fallar al borrar una clave concreta. */
class MemorySecretStorage implements SecretStorageLike {
  readonly entries = new Map<string, string>();
  failDeletesOf = new Set<string>();
  async get(key: string) {
    return this.entries.get(key);
  }
  async store(key: string, value: string) {
    this.entries.set(key, value);
  }
  async delete(key: string) {
    if (this.failDeletesOf.has(key)) throw new Error(`fallo simulado al borrar ${key}`);
    this.entries.delete(key);
  }
  secretMapKeys() {
    return [...this.entries.keys()].filter((key) => key.startsWith("aura.secretMap."));
  }
}

let dir: string;
let backend: FakeBackend;
let secrets: MemorySecretStorage;
let store: ChatStore;
let chats: ChatHistory;
let session: AccountSession;
let ui: AccountUi & Record<keyof AccountUi, ReturnType<typeof vi.fn>>;
let passwordAnswer: string | undefined;
let chatIds: string[];

/** Ejecuta AURA: Eliminar cuenta con los componentes reales. */
const runDeleteAccount = () => deleteAccount(session, ui, () => deleteLocalAccountData({ chats, history }));
const history = { deleteAll: vi.fn(async () => undefined) };

/** Lo que queda guardado en el equipo, leyendo de nuevo SQLite desde el disco. */
async function localState() {
  const reopened = await ChatStore.open(join(dir, "aura.sqlite"));
  const storedChats = reopened.listChats().length;
  await reopened.close();
  return { chats: storedChats, secretMaps: secrets.secretMapKeys().length, session: secrets.entries.has(SESSION_KEY) };
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aura-hu06-"));
  backend = new FakeBackend();
  secrets = new MemorySecretStorage();
  secrets.entries.set(UNRELATED_KEY, "valor-inventado");
  store = await ChatStore.open(join(dir, "aura.sqlite"));
  chats = new ChatHistory(store, new SecretMapStore(secrets));
  session = new AccountSession({ api: new AccountClient(ORIGIN, backend.transport), secrets, origin: ORIGIN });
  passwordAnswer = PASSWORD;
  ui = {
    input: vi.fn(async () => passwordAnswer),
    confirm: vi.fn(async () => true),
    errorWithAction: vi.fn(async () => false),
    info: vi.fn(),
    error: vi.fn(),
  };
  history.deleteAll.mockClear();
  chatIds = [];
  for (const title of ["Despliegue", "Base de datos"]) {
    const chat = await chats.createChat(title);
    await chats.savePrompt(chat.id, `Usa la clave ${FAKE_SECRET} para el bucket`);
    chatIds.push(chat.id);
  }
  await session.login("ada@example.com", PASSWORD);
});

afterEach(async () => {
  await chats.close();
  await rm(dir, { recursive: true, force: true });
});

describe("baja completa en el equipo (HU06-T06)", () => {
  it("borra la cuenta, la sesión, los chats, los mapeos de secretos y el historial, y lo comunica", async () => {
    expect(await localState()).toEqual({ chats: 2, secretMaps: 2, session: true });

    await runDeleteAccount();

    expect(backend.deleted).toBe(true);
    expect(await localState()).toEqual({ chats: 0, secretMaps: 0, session: false });
    expect(history.deleteAll).toHaveBeenCalledOnce();
    expect(secrets.entries.get(UNRELATED_KEY)).toBe("valor-inventado");
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
    expect(ui.error).not.toHaveBeenCalled();
  });

  it("después de la baja no queda ninguna credencial: el inicio de sesión falla y no hay sesión que usar", async () => {
    await runDeleteAccount();

    await expect(session.login("ada@example.com", PASSWORD)).rejects.toMatchObject({ status: 401 });
    await expect(session.currentToken()).resolves.toBeUndefined();
    expect(backend.tokens.size).toBe(0);
  });
});

describe("baja cancelada o rechazada sin borrar nada (HU06-T06)", () => {
  it.each([
    ["en la confirmación", () => ui.confirm.mockResolvedValueOnce(false)],
    ["al pedir la contraseña", () => (passwordAnswer = undefined)],
  ])("si el usuario cancela %s, no envía nada ni borra nada", async (_case, cancel) => {
    cancel();
    backend.requests.length = 0;

    await runDeleteAccount();

    expect(backend.requests).toEqual([]);
    expect(backend.deleted).toBe(false);
    expect(await localState()).toEqual({ chats: 2, secretMaps: 2, session: true });
    expect(ui.info).not.toHaveBeenCalled();
    expect(ui.error).not.toHaveBeenCalled();
  });

  it("con la contraseña incorrecta, lo indica y conserva la cuenta, la sesión y los datos", async () => {
    passwordAnswer = "otra-contraseña-inventada";

    await runDeleteAccount();

    expect(backend.deleted).toBe(false);
    expect(await localState()).toEqual({ chats: 2, secretMaps: 2, session: true });
    expect(ui.error).toHaveBeenCalledWith("La contraseña actual no es correcta.");
    expect(ui.info).not.toHaveBeenCalled();
  });

  it("con una sesión que el backend ya no acepta, lo indica y no borra la cuenta ni los datos", async () => {
    backend.tokens.clear();

    await runDeleteAccount();

    expect(backend.deleted).toBe(false);
    expect(await localState()).toMatchObject({ chats: 2, secretMaps: 2 });
    expect(ui.error).toHaveBeenCalledWith("La sesión no es válida.");
    expect(ui.info).not.toHaveBeenCalled();
  });

  it("sin sesión abierta, pide iniciar sesión y no envía nada", async () => {
    await session.logout();
    backend.requests.length = 0;

    await runDeleteAccount();

    expect(backend.requests).toEqual([]);
    expect(await localState()).toEqual({ chats: 2, secretMaps: 2, session: false });
    expect(ui.info).toHaveBeenCalledWith("No hay ninguna sesión abierta. Inicia sesión para eliminar tu cuenta.");
  });
});

describe("fallos a mitad del proceso (HU06-T06)", () => {
  it("si el backend no responde, cierra la sesión local, conserva los datos y avisa de que la baja no está confirmada", async () => {
    backend.reachable = false;

    await runDeleteAccount();

    expect(await localState()).toEqual({ chats: 2, secretMaps: 2, session: false });
    expect(ui.error).toHaveBeenCalledWith(expect.stringContaining("puede que la cuenta no se haya eliminado"));
    expect(ui.info).not.toHaveBeenCalled();
  });

  it("si falla el borrado local, no da la baja por terminada; al reintentar, termina de borrarlo todo", async () => {
    secrets.failDeletesOf.add(`aura.secretMap.${chatIds[1]}`);
    ui.errorWithAction.mockImplementationOnce(async () => {
      secrets.failDeletesOf.clear();
      return true;
    });

    await runDeleteAccount();

    expect(ui.errorWithAction).toHaveBeenCalledWith(
      "La cuenta se ha eliminado del servidor, pero no se pudieron borrar los datos guardados en este equipo.",
      "Reintentar",
    );
    expect(await localState()).toEqual({ chats: 0, secretMaps: 0, session: false });
    expect(ui.info).toHaveBeenCalledWith("Tu cuenta de AURA se ha eliminado.");
  });

  it("si falla el borrado local y el usuario no reintenta, no da la baja por terminada", async () => {
    secrets.failDeletesOf.add(`aura.secretMap.${chatIds[1]}`);

    await runDeleteAccount();

    expect(backend.deleted).toBe(true);
    expect(ui.errorWithAction).toHaveBeenCalledOnce();
    expect(ui.info).not.toHaveBeenCalled();
    // El chat cuyo mapeo no se pudo borrar se conserva con su mapeo: no queda ningún mapeo sin su chat.
    const remaining = chats.listChats().map(({ id }) => id);
    expect(remaining).toContain(chatIds[1]);
    expect(secrets.secretMapKeys().sort()).toEqual(remaining.map((id) => `aura.secretMap.${id}`).sort());
    expect(secrets.entries.has(SESSION_KEY)).toBe(false);
  });
});
