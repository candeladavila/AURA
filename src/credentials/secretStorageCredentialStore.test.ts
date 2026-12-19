import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CredentialStoreUnavailableError,
  InvalidApiKeyError,
  InvalidProviderIdError,
  type CredentialStore,
} from "./credentialStore";
import { SecretStorageCredentialStore, type SecretStorageLike } from "./secretStorageCredentialStore";

/** Doble en memoria del SecretStorage de VS Code. */
class FakeSecretStorage implements SecretStorageLike {
  readonly entries = new Map<string, string>();
  /** Si tiene valor, todas las operaciones fallan con este error, como un llavero no disponible. */
  failure: Error | undefined;

  async get(key: string): Promise<string | undefined> {
    this.throwIfFailing();
    return this.entries.get(key);
  }

  async store(key: string, value: string): Promise<void> {
    this.throwIfFailing();
    this.entries.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.throwIfFailing();
    this.entries.delete(key);
  }

  private throwIfFailing(): void {
    if (this.failure) {
      throw this.failure;
    }
  }
}

// Claves inventadas: nunca uses claves reales en las pruebas.
const OPENAI_KEY = "sk-test-FAKE-" + "000000000000a1b2";

let secrets: FakeSecretStorage;
let store: CredentialStore;

beforeEach(() => {
  secrets = new FakeSecretStorage();
  store = new SecretStorageCredentialStore(secrets);
});

describe("guardar y recuperar (CP-01)", () => {
  it("recupera la misma clave que se guardó", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);

    await expect(store.getApiKey("openai")).resolves.toBe(OPENAI_KEY);
  });

  it("quita los espacios y saltos de línea de alrededor de la clave", async () => {
    await store.saveApiKey("openai", `  ${OPENAI_KEY}\r\n`);

    await expect(store.getApiKey("openai")).resolves.toBe(OPENAI_KEY);
  });
});

const OTHER_OPENAI_KEY = "sk-test-FAKE-" + "999999999999c3d4";

describe("sustituir (CP-02)", () => {
  it("al guardar otra clave para el mismo proveedor, solo queda la nueva", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);
    await store.saveApiKey("openai", OTHER_OPENAI_KEY);

    await expect(store.getApiKey("openai")).resolves.toBe(OTHER_OPENAI_KEY);
    expect([...secrets.entries.values()].some((value) => value.includes(OPENAI_KEY))).toBe(false);
  });
});

describe("proveedor sin clave (CP-04)", () => {
  it("getApiKey y getMaskedApiKey devuelven undefined", async () => {
    await expect(store.getApiKey("openai")).resolves.toBeUndefined();
    await expect(store.getMaskedApiKey("openai")).resolves.toBeUndefined();
  });

  it("hasApiKey devuelve false", async () => {
    await expect(store.hasApiKey("openai")).resolves.toBe(false);
  });

  it("deleteApiKey no falla", async () => {
    await expect(store.deleteApiKey("openai")).resolves.toBeUndefined();
  });
});

const ANTHROPIC_KEY = "sk-ant-test-FAKE-" + "00000000000e5f6";

describe("listar proveedores con clave (CP-05)", () => {
  it("devuelve una lista vacía si no hay ninguna clave", async () => {
    await expect(store.listProvidersWithKey()).resolves.toEqual([]);
  });

  it("devuelve solo los identificadores, ordenados, sin ninguna clave", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);
    await store.saveApiKey("anthropic", ANTHROPIC_KEY);

    const providers = await store.listProvidersWithKey();

    expect(providers).toEqual(["anthropic", "openai"]);
    for (const id of providers) {
      expect(id).not.toContain(OPENAI_KEY);
      expect(id).not.toContain(ANTHROPIC_KEY);
    }
  });

  it("no repite un proveedor al sustituir su clave", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);
    await store.saveApiKey("openai", OTHER_OPENAI_KEY);

    await expect(store.listProvidersWithKey()).resolves.toEqual(["openai"]);
  });
});

describe("borrar (CP-03)", () => {
  it("la clave borrada ya no existe y el proveedor sale del listado", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);
    await store.saveApiKey("anthropic", ANTHROPIC_KEY);

    await store.deleteApiKey("openai");

    await expect(store.getApiKey("openai")).resolves.toBeUndefined();
    await expect(store.hasApiKey("openai")).resolves.toBe(false);
    await expect(store.listProvidersWithKey()).resolves.toEqual(["anthropic"]);
  });
});

describe("consultar la clave enmascarada (CP-06)", () => {
  it("devuelve 8 puntos y los 4 últimos caracteres de la clave guardada", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);

    await expect(store.getMaskedApiKey("openai")).resolves.toBe("••••••••a1b2");
  });
});

describe("datos de entrada no válidos (CP-09)", () => {
  it.each(["", "   ", "\r\n\t"])("rechaza una clave vacía o de solo espacios (%j) sin guardar nada", async (apiKey) => {
    await expect(store.saveApiKey("openai", apiKey)).rejects.toBeInstanceOf(InvalidApiKeyError);
    expect(secrets.entries.size).toBe(0);
  });

  it.each(["", "OpenAI", "open ai", "../openai", "-openai", "a".repeat(65)])(
    "rechaza el identificador %j en todas las operaciones sin guardar nada",
    async (providerId) => {
      await expect(store.saveApiKey(providerId, OPENAI_KEY)).rejects.toBeInstanceOf(InvalidProviderIdError);
      await expect(store.getApiKey(providerId)).rejects.toBeInstanceOf(InvalidProviderIdError);
      await expect(store.deleteApiKey(providerId)).rejects.toBeInstanceOf(InvalidProviderIdError);
      await expect(store.hasApiKey(providerId)).rejects.toBeInstanceOf(InvalidProviderIdError);
      await expect(store.getMaskedApiKey(providerId)).rejects.toBeInstanceOf(InvalidProviderIdError);
      expect(secrets.entries.size).toBe(0);
    },
  );

  it.each(["openai", "google-gemini", "a", "a".repeat(64)])("acepta el identificador %j", async (providerId) => {
    await store.saveApiKey(providerId, OPENAI_KEY);

    await expect(store.getApiKey(providerId)).resolves.toBe(OPENAI_KEY);
  });
});

describe("almacén no disponible (CP-10)", () => {
  // El error original repite la clave para comprobar que el almacén no la deja pasar.
  const keychainError = () => new Error(`keychain locked while storing ${OPENAI_KEY}`);

  const operations: Array<[string, () => Promise<unknown>]> = [
    ["saveApiKey", () => store.saveApiKey("openai", OPENAI_KEY)],
    ["getApiKey", () => store.getApiKey("openai")],
    ["deleteApiKey", () => store.deleteApiKey("openai")],
    ["hasApiKey", () => store.hasApiKey("openai")],
    ["listProvidersWithKey", () => store.listProvidersWithKey()],
    ["getMaskedApiKey", () => store.getMaskedApiKey("openai")],
  ];

  it.each(operations)("%s lanza CredentialStoreUnavailableError sin la clave", async (_name, operation) => {
    secrets.failure = keychainError();

    const error = await operation().then(
      () => undefined,
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(CredentialStoreUnavailableError);
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain(OPENAI_KEY);
    expect((error as Error).cause).toBeUndefined();
  });
});

describe("escrituras simultáneas (CP-11)", () => {
  it("al guardar dos proveedores a la vez, los dos aparecen en el listado", async () => {
    await Promise.all([store.saveApiKey("openai", OPENAI_KEY), store.saveApiKey("anthropic", ANTHROPIC_KEY)]);

    await expect(store.listProvidersWithKey()).resolves.toEqual(["anthropic", "openai"]);
  });

  it("al borrar uno y guardar otro a la vez, el listado refleja las dos operaciones", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);

    await Promise.all([store.deleteApiKey("openai"), store.saveApiKey("anthropic", ANTHROPIC_KEY)]);

    await expect(store.listProvidersWithKey()).resolves.toEqual(["anthropic"]);
  });
});

describe("ninguna operación filtra la clave (CP-08)", () => {
  const consoleMethods = ["log", "info", "warn", "error", "debug", "trace"] as const;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("no escribe la clave en la consola en ninguna operación, ni cuando falla", async () => {
    const spies = consoleMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
    const settle = (operation: Promise<unknown>) => operation.catch(() => undefined);

    await store.saveApiKey("openai", OPENAI_KEY);
    await store.getApiKey("openai");
    await store.hasApiKey("openai");
    await store.getMaskedApiKey("openai");
    await store.listProvidersWithKey();
    await settle(store.saveApiKey("Not Valid", OPENAI_KEY));
    secrets.failure = new Error(`keychain locked while storing ${OPENAI_KEY}`);
    await settle(store.saveApiKey("openai", OPENAI_KEY));
    await settle(store.getApiKey("openai"));
    secrets.failure = undefined;
    await store.deleteApiKey("openai");

    const loggedText = spies.flatMap((spy) => spy.mock.calls.flat()).map(String).join("\n");
    expect(loggedText).not.toContain(OPENAI_KEY);
  });

  it("solo guarda la clave en su propia entrada de SecretStorage", async () => {
    await store.saveApiKey("openai", OPENAI_KEY);
    await store.saveApiKey("anthropic", ANTHROPIC_KEY);

    for (const [name, value] of secrets.entries) {
      expect(name.startsWith("aura.apiKey")).toBe(true);
      if (name !== "aura.apiKey.openai") expect(value).not.toContain(OPENAI_KEY);
      if (name !== "aura.apiKey.anthropic") expect(value).not.toContain(ANTHROPIC_KEY);
    }
  });

  it("el error por identificador no válido no incluye la clave", async () => {
    const error = await store.saveApiKey("Not Valid", OPENAI_KEY).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(InvalidProviderIdError);
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain(OPENAI_KEY);
  });
});
