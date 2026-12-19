import { afterEach, describe, expect, it, vi } from "vitest";
import { ProviderError } from "../chat/sendPrompt";
import { checkableProviders, createConnectionChecker } from "./connectivityAdapter";
import type { ConnectionResult } from "./providersService";

const fakeKey = "sk-test-FAKE-000000000000a1b2";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Ejecuta la comprobación vigilando la consola, y verifica que la clave no aparece en nada. */
async function checkWithoutLeaks(run: () => Promise<ConnectionResult>): Promise<ConnectionResult> {
  const methods = ["log", "error", "warn", "info", "debug"] as const;
  const spies = methods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  const result = await run();
  expect(JSON.stringify([result, ...spies.map((spy) => spy.mock.calls)])).not.toContain(fakeKey);
  return result;
}

describe("contrato entre la comprobación de conectividad (HU09-T05) y el servicio de proveedores (HU09-T03)", () => {
  it("solo declara comprobables los proveedores con dirección de comprobación conocida", () => {
    expect(checkableProviders).toEqual(["openai", "groq", "deepseek", "anthropic", "gemini"]);
  });

  it("comprueba OpenAI contra su listado de modelos con la clave como Bearer", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await checkWithoutLeaks(() => createConnectionChecker()("openai", fakeKey));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      new URL("https://api.openai.com/v1/models"),
      expect.objectContaining({ headers: { Authorization: `Bearer ${fakeKey}` } }),
    );
  });

  it("comprueba Groq contra su listado de modelos con la clave como Bearer", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await checkWithoutLeaks(() => createConnectionChecker()("groq", fakeKey));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      new URL("https://api.groq.com/openai/v1/models"),
      expect.objectContaining({ redirect: "error", headers: { Authorization: `Bearer ${fakeKey}` } }),
    );
  });

  it("comprueba DeepSeek contra su listado de modelos con la clave como Bearer", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await checkWithoutLeaks(() => createConnectionChecker()("deepseek", fakeKey));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      new URL("https://api.deepseek.com/models"),
      expect.objectContaining({ redirect: "error", headers: { Authorization: `Bearer ${fakeKey}` } }),
    );
  });

  it("comprueba Anthropic con su clave y versión de API", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await checkWithoutLeaks(() => createConnectionChecker()("anthropic", fakeKey));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      new URL("https://api.anthropic.com/v1/models"),
      expect.objectContaining({ redirect: "error", headers: { "x-api-key": fakeKey, "anthropic-version": "2023-06-01" } }),
    );
  });

  it("comprueba Gemini con la clave en su cabecera, sin incluirla en la URL", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await checkWithoutLeaks(() => createConnectionChecker()("gemini", fakeKey));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      new URL("https://generativelanguage.googleapis.com/v1beta/models"),
      expect.objectContaining({ redirect: "error", headers: { "x-goog-api-key": fakeKey } }),
    );
  });

  it.each([401, 403])("traduce el rechazo de la clave (HTTP %i) a invalid-key", async (status) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(fakeKey, { status }));

    expect(await checkWithoutLeaks(() => createConnectionChecker()("openai", fakeKey)))
      .toEqual({ ok: false, reason: "invalid-key" });
  });

  it("reconoce una clave de Gemini inválida cuando devuelve HTTP 400 con API_KEY_INVALID", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({
      error: { message: fakeKey, details: [{ reason: "API_KEY_INVALID" }] },
    }), { status: 400 }));

    expect(await checkWithoutLeaks(() => createConnectionChecker()("gemini", fakeKey)))
      .toEqual({ ok: false, reason: "invalid-key" });
  });

  it.each(["openai", "anthropic", "gemini", "groq", "deepseek"])(
    "distingue errores de autenticación, proveedor y red sin revelar la clave para %s",
    async (providerId) => {
      const fetchMock = vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(fakeKey, { status: 401 }))
        .mockResolvedValueOnce(new Response(fakeKey, { status: 403 }))
        .mockResolvedValueOnce(new Response(fakeKey, { status: 503 }))
        .mockRejectedValueOnce(new Error(fakeKey));
      const check = createConnectionChecker();

      expect(await checkWithoutLeaks(() => check(providerId, fakeKey))).toEqual({ ok: false, reason: "invalid-key" });
      expect(await checkWithoutLeaks(() => check(providerId, fakeKey))).toEqual({ ok: false, reason: "invalid-key" });
      expect(await checkWithoutLeaks(() => check(providerId, fakeKey))).toEqual({ ok: false, reason: "provider-error" });
      expect(await checkWithoutLeaks(() => check(providerId, fakeKey))).toEqual({ ok: false, reason: "network" });
      expect(fetchMock).toHaveBeenCalledTimes(4);
    },
  );

  it.each([
    JSON.stringify({ error: { details: [{ reason: "OTHER_ERROR" }], message: fakeKey } }),
    fakeKey,
  ])("no confunde otros errores 400 de Gemini con una clave inválida", async (body) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(body, { status: 400 }));

    expect(await checkWithoutLeaks(() => createConnectionChecker()("gemini", fakeKey)))
      .toEqual({ ok: false, reason: "provider-error" });
  });

  it("traduce un error del proveedor (HTTP 503) a provider-error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 503 }));

    expect(await checkWithoutLeaks(() => createConnectionChecker()("openai", fakeKey)))
      .toEqual({ ok: false, reason: "provider-error" });
  });

  it("traduce un fallo de red a network", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error(`fallo con ${fakeKey}`));

    expect(await checkWithoutLeaks(() => createConnectionChecker()("openai", fakeKey)))
      .toEqual({ ok: false, reason: "network" });
  });

  it("traduce el tiempo agotado, que la comprobación cuenta como fallo de red, a network", async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => reject(new Error("tiempo agotado")));
    }));

    const pending = createConnectionChecker()("openai", fakeKey);
    await vi.advanceTimersByTimeAsync(15_000);

    expect(await pending).toEqual({ ok: false, reason: "network" });
  });

  it("convierte el error ENDPOINT de una dirección insegura en provider-error sin hacer la petición", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const check = createConnectionChecker({ endpoints: { openai: "http://api.openai.com/v1/models" } });

    expect(await checkWithoutLeaks(() => check("openai", fakeKey))).toEqual({ ok: false, reason: "provider-error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("convierte el error AUTHENTICATION de una clave vacía en invalid-key sin hacer la petición", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    expect(await createConnectionChecker()("openai", "   ")).toEqual({ ok: false, reason: "invalid-key" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["NETWORK", "network"],
    ["PROVIDER", "provider-error"],
    ["AUTHENTICATION", "invalid-key"],
    ["ENDPOINT", "provider-error"],
  ] as const)("convierte cualquier ProviderError %s lanzado en un resultado de fallo", async (code, reason) => {
    const check = createConnectionChecker({ validate: async () => { throw new ProviderError(code); } });

    await expect(checkWithoutLeaks(() => check("openai", fakeKey))).resolves.toEqual({ ok: false, reason });
  });

  it("convierte cualquier otro error lanzado en provider-error sin dejar pasar su texto", async () => {
    const check = createConnectionChecker({ validate: async () => { throw new Error(`inesperado ${fakeKey}`); } });

    await expect(checkWithoutLeaks(() => check("openai", fakeKey))).resolves.toEqual({ ok: false, reason: "provider-error" });
  });

  it("no hace ninguna petición para un proveedor sin dirección de comprobación", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    expect(await createConnectionChecker()("desconocido", fakeKey)).toEqual({ ok: false, reason: "provider-error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
