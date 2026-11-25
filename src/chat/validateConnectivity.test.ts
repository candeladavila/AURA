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
