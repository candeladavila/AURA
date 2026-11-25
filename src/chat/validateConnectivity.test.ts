import { expect, it, vi } from "vitest";
import * as provider from "./sendPrompt";

it("informa del éxito al validar una clave guardada", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));
  try {
    const validate = Reflect.get(provider, "validateConnectivity") ?? (async () => undefined);
    const result = await validate({ id: "test", modelsUrl: "https://proveedor.invalid/v1/models" }, { getApiKey: async () => "clave-inventada" });
    expect(result).toBe("valid");
  } finally {
    vi.restoreAllMocks();
  }
});

it.each([401, 403])("distingue una clave rechazada con HTTP %i sin revelar la clave", async (status) => {
  const key = "clave-inventada-secreta";
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(key, { status }));
  try {
    const result = await provider.validateConnectivity({ id: "test", modelsUrl: "https://proveedor.invalid/v1/models" }, { getApiKey: async () => key });
    expect(result).toBe("invalid");
    expect(JSON.stringify(result)).not.toContain(key);
  } finally { vi.restoreAllMocks(); }
});

it("distingue un fallo de red sin revelar el error original", async () => {
  const key = "clave-inventada-secreta";
  vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error(key));
  try {
    const result = await provider.validateConnectivity({ id: "test", modelsUrl: "https://proveedor.invalid/v1/models" }, { getApiKey: async () => key });
    expect(result).toBe("network_error");
    expect(JSON.stringify(result)).not.toContain(key);
  } finally { vi.restoreAllMocks(); }
});

it("comprueba una clave temporal sin consultar el almacén", async () => {
  const key = "clave-temporal-inventada";
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));
  try {
    const validate = Reflect.get(provider, "validateConnectivity");
    expect(await validate({ id: "test", modelsUrl: "https://proveedor.invalid/v1/models" }, { apiKey: key })).toBe("valid");
    expect(fetchMock).toHaveBeenCalledWith(new URL("https://proveedor.invalid/v1/models"), expect.objectContaining({
      redirect: "error", headers: { Authorization: `Bearer ${key}` },
    }));
  } finally { vi.restoreAllMocks(); }
});

it.each(["http://proveedor.invalid/v1/models", "https://usuario@proveedor.invalid/v1/models"])("rechaza destinos inseguros antes de consultar la clave: %s", async (modelsUrl) => {
  const getApiKey = vi.fn(async () => "clave-inventada");
  await expect(provider.validateConnectivity({ id: "test", modelsUrl }, { getApiKey })).rejects.toMatchObject({ code: "ENDPOINT" });
  expect(getApiKey).not.toHaveBeenCalled();
});

it("no confunde un fallo del proveedor con una conexión válida", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 503 }));
  try {
    await expect(provider.validateConnectivity({ id: "test", modelsUrl: "https://proveedor.invalid/v1/models" }, { apiKey: "clave-inventada" })).resolves.toBe("provider_error");
  } finally { vi.restoreAllMocks(); }
});

it("limita el tiempo de conexión y lo comunica como fallo de red", async () => {
  vi.useFakeTimers();
  let signal: AbortSignal | undefined;
  vi.spyOn(globalThis, "fetch").mockImplementation((_url, options) => new Promise((_resolve, reject) => {
    signal = options?.signal ?? undefined;
    signal?.addEventListener("abort", () => reject(new Error("tiempo agotado")));
  }));
  try {
    const operation = provider.validateConnectivity({ id: "test", modelsUrl: "https://proveedor.invalid/v1/models" }, { apiKey: "clave-inventada" });
    await vi.advanceTimersByTimeAsync(15000);
    expect(signal?.aborted).toBe(true);
    await expect(operation).resolves.toBe("network_error");
  } finally { vi.useRealTimers(); vi.restoreAllMocks(); }
});
