import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountApiError } from "./accountClient";
import { AccountSession, type AccountApi, type SecretStorageLike } from "./accountSession";

// Datos inventados: ninguna contraseña ni token corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const TOKEN = "token-inventado-de-prueba-0000000000000000000";
const NOW = new Date("2026-12-04T10:00:00.000Z");
const ORIGIN = "https://localhost:8443";

class FakeSecretStorage implements SecretStorageLike {
  readonly entries = new Map<string, string>();
  async get(key: string) {
    return this.entries.get(key);
  }
  async store(key: string, value: string) {
    this.entries.set(key, value);
  }
  async delete(key: string) {
    this.entries.delete(key);
  }
}

let secrets: FakeSecretStorage;
let api: { [K in keyof AccountApi]: ReturnType<typeof vi.fn> };
let clock: Date;
let session: AccountSession;

beforeEach(() => {
  secrets = new FakeSecretStorage();
  clock = NOW;
  api = {
    register: vi.fn(),
    login: vi.fn(async () => ({ token: TOKEN, expiresAt: "2026-12-04T11:00:00.000Z" })),
    logout: vi.fn(async () => undefined),
    requestPasswordReset: vi.fn(async () => undefined),
    confirmPasswordReset: vi.fn(async () => undefined),
    deleteAccount: vi.fn(async () => undefined),
  };
  session = new AccountSession({ api: api as unknown as AccountApi, secrets, origin: ORIGIN, now: () => clock });
});

describe("iniciar sesión (CP-06)", () => {
  it("guarda el token y su caducidad solo en SecretStorage", async () => {
    await session.login("ada@example.com", PASSWORD);

    expect(api.login).toHaveBeenCalledWith("ada@example.com", PASSWORD);
    expect([...secrets.entries.keys()]).toEqual(["aura.session"]);
    expect(JSON.parse(secrets.entries.get("aura.session")!)).toEqual({
      token: TOKEN,
      expiresAt: "2026-12-04T11:00:00.000Z",
      origin: ORIGIN,
    });
    await expect(session.currentToken()).resolves.toBe(TOKEN);
  });

  it("no guarda nada si el backend rechaza las credenciales", async () => {
    api.login.mockRejectedValueOnce(new AccountApiError(401, "Correo o contraseña incorrectos."));

    await expect(session.login("ada@example.com", "otra-contraseña-inventada")).rejects.toMatchObject({ status: 401 });
    expect(secrets.entries.size).toBe(0);
  });
});

describe("cerrar sesión (CP-07)", () => {
  it("avisa al backend con el token y borra la sesión local", async () => {
    await session.login("ada@example.com", PASSWORD);

    await session.logout();

    expect(api.logout).toHaveBeenCalledWith(TOKEN);
    expect(secrets.entries.size).toBe(0);
    await expect(session.currentToken()).resolves.toBeUndefined();
  });

  it("borra la sesión local aunque el backend no responda", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.logout.mockRejectedValueOnce(new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."));

    await session.logout();

    expect(secrets.entries.size).toBe(0);
  });

  it("sin sesión guardada no llama al backend", async () => {
    await session.logout();

    expect(api.logout).not.toHaveBeenCalled();
  });
});

describe("solicitar la baja de la cuenta (HU06-T01, T02)", () => {
  it("la solicita al backend con el token de la sesión y la contraseña actual, y devuelve true", async () => {
    await session.login("ada@example.com", PASSWORD);

    await expect(session.deleteAccount(PASSWORD)).resolves.toBe(true);

    expect(api.deleteAccount).toHaveBeenCalledWith(TOKEN, PASSWORD);
  });

  it("sin sesión vigente no llama al backend y devuelve false", async () => {
    await expect(session.deleteAccount(PASSWORD)).resolves.toBe(false);

    expect(api.deleteAccount).not.toHaveBeenCalled();
  });

  it("si el backend rechaza la baja, propaga el error", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.deleteAccount.mockRejectedValueOnce(new AccountApiError(500, "El servidor de cuentas ha devuelto un error inesperado."));

    await expect(session.deleteAccount(PASSWORD)).rejects.toMatchObject({ status: 500 });
  });
});

describe("sesión local tras la baja (HU06-T04)", () => {
  it("borra la sesión local cuando el backend confirma la baja", async () => {
    await session.login("ada@example.com", PASSWORD);

    await session.deleteAccount(PASSWORD);

    expect(secrets.entries.size).toBe(0);
  });

  it("borra la sesión local aunque el backend no responda, y propaga el error", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.deleteAccount.mockRejectedValueOnce(new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."));

    await expect(session.deleteAccount(PASSWORD)).rejects.toMatchObject({ status: 0 });

    expect(secrets.entries.size).toBe(0);
  });

  it.each([
    [403, "La contraseña actual no es correcta."],
    [500, "El servidor de cuentas ha devuelto un error inesperado."],
  ])("conserva la sesión local si el backend responde %i", async (status, message) => {
    await session.login("ada@example.com", PASSWORD);
    api.deleteAccount.mockRejectedValueOnce(new AccountApiError(status, message));

    await expect(session.deleteAccount(PASSWORD)).rejects.toMatchObject({ status });

    await expect(session.currentToken()).resolves.toBe(TOKEN);
  });
});

describe("sesión caducada (CP-08)", () => {
  it("la considera cerrada y la borra", async () => {
    await session.login("ada@example.com", PASSWORD);
    clock = new Date("2026-12-04T11:00:00.000Z");

    await expect(session.currentToken()).resolves.toBeUndefined();
    expect(secrets.entries.size).toBe(0);
  });
});

describe("registro", () => {
  it("crea la cuenta en el backend sin guardar nada en local", async () => {
    const account = { id: "1", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };
    api.register.mockResolvedValueOnce(account);

    await expect(
      session.register({ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD }),
    ).resolves.toEqual(account);
    expect(secrets.entries.size).toBe(0);
  });
});

describe("cerrar sesión sin una sesión vigente (revisión de la #100)", () => {
  it("devuelve true si había una sesión abierta y la cierra", async () => {
    await session.login("ada@example.com", PASSWORD);

    await expect(session.logout()).resolves.toBe(true);
  });

  it("devuelve false si no hay sesión guardada", async () => {
    await expect(session.logout()).resolves.toBe(false);
  });

  it("con una sesión caducada, la borra sin llamar al backend y devuelve false", async () => {
    await session.login("ada@example.com", PASSWORD);
    clock = new Date("2026-12-04T11:00:00.000Z");

    await expect(session.logout()).resolves.toBe(false);
    expect(api.logout).not.toHaveBeenCalled();
    expect(secrets.entries.size).toBe(0);
  });
});

describe("sesión guardada dañada (revisión de la #100)", () => {
  it.each(["no-es-json", '{"token":42}', "null"])("se trata como sin sesión y se borra (%j)", async (value) => {
    secrets.entries.set("aura.session", value);

    await expect(session.currentToken()).resolves.toBeUndefined();
    expect(secrets.entries.size).toBe(0);
  });

  it("cerrar sesión con un valor dañado lo borra y devuelve false sin llamar al backend", async () => {
    secrets.entries.set("aura.session", "no-es-json");

    await expect(session.logout()).resolves.toBe(false);
    expect(api.logout).not.toHaveBeenCalled();
    expect(secrets.entries.size).toBe(0);
  });
});

describe("iniciar sesión con una sesión ya abierta (revisión de la #100)", () => {
  const NEW_TOKEN = "token-inventado-nuevo-11111111111111111111111";

  it("revoca la sesión anterior en el backend después de abrir la nueva", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.login.mockResolvedValueOnce({ token: NEW_TOKEN, expiresAt: "2026-12-04T11:30:00.000Z" });

    await session.login("ada@example.com", PASSWORD);

    expect(api.logout).toHaveBeenCalledWith(TOKEN);
    await expect(session.currentToken()).resolves.toBe(NEW_TOKEN);
  });

  it("si el nuevo inicio de sesión falla, conserva la sesión anterior", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.login.mockRejectedValueOnce(new AccountApiError(401, "Correo o contraseña incorrectos."));

    await expect(session.login("ada@example.com", "otra-contraseña-inventada")).rejects.toMatchObject({ status: 401 });
    expect(api.logout).not.toHaveBeenCalled();
    await expect(session.currentToken()).resolves.toBe(TOKEN);
  });

  it("si revocar la anterior falla, la nueva sesión queda guardada igualmente", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.login.mockResolvedValueOnce({ token: NEW_TOKEN, expiresAt: "2026-12-04T11:30:00.000Z" });
    api.logout.mockRejectedValueOnce(new AccountApiError(0, "No se pudo conectar con el servidor de cuentas."));

    await expect(session.login("ada@example.com", PASSWORD)).resolves.toBeUndefined();
    await expect(session.currentToken()).resolves.toBe(NEW_TOKEN);
  });
});

describe("sesión ligada al servidor que la emitió (revisión de la #100)", () => {
  const OTHER_ORIGIN = "https://otro-servidor.invalid";

  function sessionFor(origin: string) {
    const otherApi = { register: vi.fn(), login: vi.fn(async () => ({ token: "token-inventado-del-otro-servidor-00000000000", expiresAt: "2026-12-04T11:00:00.000Z" })), logout: vi.fn(async () => undefined) };
    return { otherApi, other: new AccountSession({ api: otherApi as unknown as AccountApi, secrets, origin, now: () => clock }) };
  }

  it("cerrar sesión contra otro servidor no le envía el token y borra la sesión local", async () => {
    await session.login("ada@example.com", PASSWORD);
    const { other, otherApi } = sessionFor(OTHER_ORIGIN);

    await expect(other.logout()).resolves.toBe(false);
    expect(otherApi.logout).not.toHaveBeenCalled();
    expect(secrets.entries.size).toBe(0);
  });

  it("iniciar sesión en otro servidor no le envía el token anterior", async () => {
    await session.login("ada@example.com", PASSWORD);
    const { other, otherApi } = sessionFor(OTHER_ORIGIN);

    await other.login("ada@example.com", PASSWORD);

    expect(otherApi.logout).not.toHaveBeenCalled();
    expect(api.logout).not.toHaveBeenCalled();
    expect(JSON.parse(secrets.entries.get("aura.session")!).origin).toBe(OTHER_ORIGIN);
  });

  it.each([
    ["sin origen (formato anterior)", { token: TOKEN, expiresAt: "2026-12-04T11:00:00.000Z" }],
    ["con una fecha no válida", { token: TOKEN, expiresAt: "no-es-una-fecha", origin: ORIGIN }],
  ])("una sesión guardada %s se trata como dañada y se borra", async (_case, stored) => {
    secrets.entries.set("aura.session", JSON.stringify(stored));

    await expect(session.currentToken()).resolves.toBeUndefined();
    expect(secrets.entries.size).toBe(0);
  });
});

describe("recuperar la contraseña (HU13-T02)", () => {
  const CODE = "codigo-inventado-de-prueba-000000000000000000";
  const NEW_PASSWORD = "otra-contraseña-inventada";

  it("pide el código al backend", async () => {
    await session.requestPasswordReset("ada@example.com");

    expect(api.requestPasswordReset).toHaveBeenCalledWith("ada@example.com");
  });

  it("al restablecer la contraseña borra la sesión local, que el backend ya ha cerrado", async () => {
    await session.login("ada@example.com", PASSWORD);

    await session.resetPassword(CODE, NEW_PASSWORD);

    expect(api.confirmPasswordReset).toHaveBeenCalledWith(CODE, NEW_PASSWORD);
    expect(secrets.entries.size).toBe(0);
  });

  it("si el backend rechaza el código, conserva la sesión local", async () => {
    await session.login("ada@example.com", PASSWORD);
    api.confirmPasswordReset.mockRejectedValueOnce(new AccountApiError(400, "El código no es válido o ha caducado."));

    await expect(session.resetPassword(CODE, NEW_PASSWORD)).rejects.toThrow("El código no es válido o ha caducado.");
    await expect(session.currentToken()).resolves.toBe(TOKEN);
  });
});

describe("baja confirmada con fallo en la limpieza local (HU06-T05, revisión de la #204)", () => {
  it("si el backend confirma la baja pero no se puede borrar la sesión, lo indica en el error", async () => {
    await session.login("ada@example.com", PASSWORD);
    vi.spyOn(secrets, "delete").mockRejectedValueOnce(new Error("fallo simulado del llavero"));

    await expect(session.deleteAccount(PASSWORD)).rejects.toMatchObject({ accountDeleted: true });

    expect(api.deleteAccount).toHaveBeenCalledOnce();
  });

  it("forget() borra la sesión guardada sin llamar al backend", async () => {
    await session.login("ada@example.com", PASSWORD);

    await session.forget();

    expect(secrets.entries.size).toBe(0);
    expect(api.logout).not.toHaveBeenCalled();
  });
});
