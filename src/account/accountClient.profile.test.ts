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

const NEW_PASSWORD = "otra-contraseña-inventada";
const CURRENT_PASSWORD = "contraseña-inventada-segura";

describe("modificación de la cuenta (HU08-T09)", () => {
  it("guarda los datos cambiados con PATCH /auth/me y devuelve la cuenta guardada", async () => {
    const saved = { ...USER, lastName: "Byron" };
    const { client, transport } = clientAnswering(200, saved);

    await expect(client.updateProfile(TOKEN, { lastName: "Byron" })).resolves.toEqual(saved);
    expect(transport).toHaveBeenCalledWith({
      method: "PATCH",
      url: new URL("https://localhost:8443/auth/me"),
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ lastName: "Byron" }),
    });
  });

  it("rechaza una respuesta de PATCH sin los datos de la cuenta", async () => {
    const { client } = clientAnswering(200, { id: USER.id });

    await expect(client.updateProfile(TOKEN, { lastName: "Byron" })).rejects.toMatchObject({
      name: "AccountApiError",
      message: "El servidor de cuentas ha devuelto una respuesta no válida.",
    });
  });

  it("cambia la contraseña con PUT /auth/me/password", async () => {
    const { client, transport } = clientAnswering(204, undefined);

    await expect(client.changePassword(TOKEN, CURRENT_PASSWORD, NEW_PASSWORD)).resolves.toBeUndefined();
    expect(transport).toHaveBeenCalledWith({
      method: "PUT",
      url: new URL("https://localhost:8443/auth/me/password"),
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD }),
    });
  });

  it("indica el campo de un 400", async () => {
    const { client } = clientAnswering(400, { message: "Los datos de la cuenta no son válidos.", field: "email" });

    await expect(client.updateProfile(TOKEN, { email: "no-es-un-correo" })).rejects.toMatchObject({
      name: "AccountApiError", status: 400, field: "email",
    });
  });

  it.each([
    ["sin campo", { message: "Los datos de la cuenta no son válidos." }],
    ["con un campo que no es texto", { message: "Los datos de la cuenta no son válidos.", field: 3 }],
  ])("no indica campo en un 400 %s", async (_case, body) => {
    const { client } = clientAnswering(400, body);

    const error = await client.updateProfile(TOKEN, { email: "no-es-un-correo" }).catch((reason: unknown) => reason);

    expect(error).toMatchObject({ name: "AccountApiError", status: 400 });
    expect(error).not.toHaveProperty("field");
  });

  it("no indica campo fuera de un 400", async () => {
    const { client } = clientAnswering(409, { message: "Ya existe una cuenta con ese correo.", field: "email" });

    const error = await client.updateProfile(TOKEN, { email: "otra@example.com" }).catch((reason: unknown) => reason);

    expect(error).toMatchObject({ name: "AccountApiError", status: 409 });
    expect(error).not.toHaveProperty("field");
  });
});
