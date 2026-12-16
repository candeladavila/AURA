import { expect, it, vi } from "vitest";
import { AccountClient } from "./accountClient";

const incident = { credentialType: "github-token", detectedAt: "2026-12-14T10:29:59.000Z" };
const range = { from: "2026-12-13T23:00:00.000Z", to: "2026-12-14T23:00:00.000Z" };
const token = "token-inventado";
const secret = "secreto-ficticio-de-prueba";

it("consulta las incidencias de la sesión por intervalo y proyecta solo sus metadatos", async () => {
  const transport = vi.fn(async () => ({
    status: 200, body: { incidents: [{ ...incident, value: secret, userId: "identificador-ficticio" }] },
  }));
  const client = new AccountClient("https://localhost:8443", transport);
  expect(typeof client.listIncidents).toBe("function");
  await expect(client.listIncidents(token, range)).resolves.toEqual([incident]);
  expect(transport).toHaveBeenCalledWith(expect.objectContaining({
    method: "GET", headers: { authorization: `Bearer ${token}` },
    url: new URL("https://localhost:8443/incidents?" + new URLSearchParams(range)),
  }));
});

it.each([
  [200, { incidents: [{ ...incident, credentialType: secret }] }, 0],
  [200, { incidents: [{ ...incident, detectedAt: secret }] }, 0],
  [401, { message: secret }, 401],
] as const)("descarta campos inválidos y errores del listado sin exponer texto remoto", async (status, body, expectedStatus) => {
  const client = new AccountClient("https://localhost:8443", async () => ({ status, body }));
  expect(typeof client.listIncidents).toBe("function");
  const operation = client.listIncidents(token);
  await expect(operation).rejects.toMatchObject({ status: expectedStatus });
  await expect(operation).rejects.not.toThrow(secret);
});
