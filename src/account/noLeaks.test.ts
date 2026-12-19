import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountClient } from "./accountClient";
import { AccountSession, type SecretStorageLike } from "./accountSession";

// Datos inventados: ninguna contraseña ni token corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const TOKEN = "token-inventado-de-prueba-0000000000000000000";

function secretsInMemory(): SecretStorageLike & { entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    get: async (key) => entries.get(key),
    store: async (key, value) => void entries.set(key, value),
    delete: async (key) => void entries.delete(key),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sin fugas del token ni de la contraseña (CP-09)", () => {
  it("ninguna operación los escribe en la consola ni en los errores, tampoco cuando falla el backend", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const answers = [
      { status: 200, body: { token: TOKEN, expiresAt: "2999-01-01T00:00:00.000Z" } },
      { status: 500, body: { message: `fallo con ${TOKEN} y ${PASSWORD}` } },
    ];
    const transport = vi.fn(async () => answers.shift() ?? Promise.reject(new Error(`ECONNRESET Bearer ${TOKEN}`)));
    const client = new AccountClient("https://localhost:8443", transport);
    const session = new AccountSession({ api: client, secrets: secretsInMemory(), origin: client.origin });
    const errors: unknown[] = [];

    await session.login("ada@example.com", PASSWORD);
    await client.logout(TOKEN).catch((error: unknown) => errors.push(error));
    await client.login("ada@example.com", PASSWORD).catch((error: unknown) => errors.push(error));
    await session.logout();

    const written = [
      ...spies.flatMap((spy) => spy.mock.calls.flat()),
      ...errors.map((error) => JSON.stringify(error, Object.getOwnPropertyNames(error))),
    ].join("\n");
    expect(errors).toHaveLength(2);
    expect(written).not.toContain(TOKEN);
    expect(written).not.toContain(PASSWORD);
  });
});
