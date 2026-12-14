import { describe, expect, it, vi } from "vitest";
import { AccountClient } from "./accountClient";

describe("dirección del servidor de cuentas (CP-05)", () => {
  it.each(["http://localhost:8443", "localhost:8443", "ftp://localhost"])("rechaza %j sin enviar nada", (url) => {
    const transport = vi.fn();

    expect(() => new AccountClient(url, transport)).toThrow("La dirección del servidor de cuentas debe usar HTTPS.");
    expect(transport).not.toHaveBeenCalled();
  });

  it("acepta una dirección HTTPS", () => {
    expect(() => new AccountClient("https://localhost:8443", vi.fn())).not.toThrow();
  });
});

// Datos inventados: ninguna contraseña ni token corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";
const TOKEN = "token-inventado-de-prueba-0000000000000000000";
const USER = { id: "11111111-1111-1111-1111-111111111111", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" };

function clientAnswering(status: number, body: unknown) {
  const transport = vi.fn(async () => ({ status, body }));
  return { client: new AccountClient("https://localhost:8443", transport), transport };
}

describe("llamadas a la API de cuentas", () => {
  it("registra al usuario con un POST JSON a /auth/register", async () => {
    const { client, transport } = clientAnswering(201, USER);

    await expect(
      client.register({ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD }),
    ).resolves.toEqual(USER);
    expect(transport).toHaveBeenCalledWith({
      method: "POST",
      url: new URL("https://localhost:8443/auth/register"),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD }),
    });
  });

  it("inicia sesión y devuelve el token y su caducidad", async () => {
    const { client, transport } = clientAnswering(200, { token: TOKEN, expiresAt: "2026-12-04T11:00:00.000Z" });

    await expect(client.login("ada@example.com", PASSWORD)).resolves.toEqual({
      token: TOKEN,
      expiresAt: "2026-12-04T11:00:00.000Z",
    });
    expect(transport).toHaveBeenCalledWith(
      expect.objectContaining({ method: "POST", url: new URL("https://localhost:8443/auth/login") }),
    );
  });

  it("cierra la sesión con el token en la cabecera Authorization", async () => {
    const { client, transport } = clientAnswering(204, undefined);

    await expect(client.logout(TOKEN)).resolves.toBeUndefined();
    expect(transport).toHaveBeenCalledWith({
      method: "POST",
      url: new URL("https://localhost:8443/auth/logout"),
      headers: { authorization: `Bearer ${TOKEN}` },
    });
  });

  it("solicita la baja de la cuenta con el token de la sesión y la contraseña actual (HU06-T01, T02)", async () => {
    const { client, transport } = clientAnswering(204, undefined);

    await expect(client.deleteAccount(TOKEN, PASSWORD)).resolves.toBeUndefined();
    expect(transport).toHaveBeenCalledWith({
      method: "DELETE",
      url: new URL("https://localhost:8443/auth/me"),
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: PASSWORD }),
    });
  });

  it.each([
    [409, { message: "Ya existe una cuenta con ese correo." }, "Ya existe una cuenta con ese correo."],
    [401, { message: "Correo o contraseña incorrectos." }, "Correo o contraseña incorrectos."],
    [500, "respuesta inesperada", "El servidor de cuentas ha devuelto un error inesperado."],
  ])("convierte una respuesta %i en un AccountApiError con el mensaje del backend", async (status, body, message) => {
    const { client } = clientAnswering(status, body);

    await expect(client.login("ada@example.com", PASSWORD)).rejects.toMatchObject({
      name: "AccountApiError",
      status,
      message,
    });
  });

  it("si no hay conexión, lanza un error fijo sin el error original", async () => {
    const transport = vi.fn(async () => {
      throw new Error(`connect ECONNREFUSED con Authorization: Bearer ${TOKEN}`);
    });
    const client = new AccountClient("https://localhost:8443", transport);

    const error = await client.logout(TOKEN).catch((reason: unknown) => reason);

    expect(error).toMatchObject({ name: "AccountApiError", status: 0, message: "No se pudo conectar con el servidor de cuentas." });
    expect((error as Error).cause).toBeUndefined();
  });
});

describe("respuesta correcta sin el cuerpo esperado", () => {
  it.each([
    ["sin cuerpo", undefined],
    ["sin token", { expiresAt: "2026-12-04T11:00:00.000Z" }],
    ["sin caducidad", { token: TOKEN }],
  ])("el inicio de sesión %s lanza un AccountApiError en vez de devolver datos vacíos", async (_case, body) => {
    const { client } = clientAnswering(200, body);

    await expect(client.login("ada@example.com", PASSWORD)).rejects.toMatchObject({
      name: "AccountApiError",
      message: "El servidor de cuentas ha devuelto una respuesta no válida.",
    });
  });

  it.each([
    ["register", (client: AccountClient) => client.register({ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", password: PASSWORD })],
  ])("%s sin los datos del usuario lanza un AccountApiError", async (_case, call) => {
    const { client } = clientAnswering(200, undefined);

    await expect(call(client)).rejects.toMatchObject({
      name: "AccountApiError",
      message: "El servidor de cuentas ha devuelto una respuesta no válida.",
    });
  });
});

describe("origen y fecha de caducidad (revisión de la #100)", () => {
  it("expone el origen HTTPS del servidor de cuentas", () => {
    expect(new AccountClient("https://localhost:8443/ruta/", vi.fn()).origin).toBe("https://localhost:8443");
  });

  it("rechaza un inicio de sesión cuya caducidad no es una fecha válida", async () => {
    const { client } = clientAnswering(200, { token: TOKEN, expiresAt: "no-es-una-fecha" });

    await expect(client.login("ada@example.com", PASSWORD)).rejects.toMatchObject({
      name: "AccountApiError",
      message: "El servidor de cuentas ha devuelto una respuesta no válida.",
    });
  });
});

describe("recuperación de contraseña (HU13-T02, contrato de api-cuentas.md)", () => {
  const CODE = "codigo-inventado-de-prueba-000000000000000000";

  it("pide el código con un POST JSON a /auth/password-reset/request", async () => {
    const { client, transport } = clientAnswering(202, {
      message: "Si el correo está registrado, recibirás un código para restablecer la contraseña.",
    });

    await expect(client.requestPasswordReset("ada@example.com")).resolves.toBeUndefined();
    expect(transport).toHaveBeenCalledWith({
      method: "POST",
      url: new URL("https://localhost:8443/auth/password-reset/request"),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ada@example.com" }),
    });
  });

  it("fija la contraseña nueva con un POST JSON a /auth/password-reset/confirm", async () => {
    const { client, transport } = clientAnswering(204, undefined);

    await expect(client.confirmPasswordReset(CODE, PASSWORD)).resolves.toBeUndefined();
    expect(transport).toHaveBeenCalledWith({
      method: "POST",
      url: new URL("https://localhost:8443/auth/password-reset/confirm"),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: CODE, newPassword: PASSWORD }),
    });
  });

  it.each([
    ["El código no es válido o ha caducado.", { message: "El código no es válido o ha caducado." }],
    ["Los datos de recuperación no son válidos.", { message: "Los datos de recuperación no son válidos.", field: "newPassword" }],
  ])("muestra el mensaje fijo del backend: %s", async (message, body) => {
    const { client } = clientAnswering(400, body);

    await expect(client.confirmPasswordReset(CODE, "corta")).rejects.toMatchObject({ status: 400, message });
  });
});
