import { describe, expect, it, vi } from "vitest";
import { AccountClient } from "./accountClient";

// Datos inventados: el token no corresponde a ninguna sesión real.
const TOKEN = "token-inventado-de-prueba-0000000000000000000";
const USER = { id: "11111111-1111-1111-1111-111111111111", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };

function clientAnswering(status: number, body: unknown) {
  const transport = vi.fn(async () => ({ status, body }));
  return { client: new AccountClient("https://localhost:8443", transport), transport };
}

describe("datos de la cuenta (HU08-T02)", () => {
  it("lee la cuenta con GET /auth/me y el token en la cabecera Authorization", async () => {
    const { client, transport } = clientAnswering(200, USER);

    await expect(client.me(TOKEN)).resolves.toEqual(USER);
    expect(transport).toHaveBeenCalledWith({
      method: "GET",
      url: new URL("https://localhost:8443/auth/me"),
      headers: { authorization: `Bearer ${TOKEN}` },
    });
  });

  it.each([
    ["sin nombre", { ...USER, firstName: undefined }],
    ["sin apellidos", { ...USER, lastName: 7 }],
    ["sin correo", { ...USER, email: "" }],
    ["vacía", undefined],
  ])("rechaza una respuesta %s", async (_case, body) => {
    const { client } = clientAnswering(200, body);

    await expect(client.me(TOKEN)).rejects.toMatchObject({
      name: "AccountApiError",
      message: "El servidor de cuentas ha devuelto una respuesta no válida.",
    });
  });

  it("propaga el 401 con su código", async () => {
    const { client } = clientAnswering(401, { message: "La sesión no es válida." });

    await expect(client.me(TOKEN)).rejects.toMatchObject({ name: "AccountApiError", status: 401 });
  });
});
