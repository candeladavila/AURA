import { expect, it, vi } from "vitest";
import * as command from "./sendPrompt";

it("integra la comprobación con la credencial guardada y comunica el éxito", async () => {
  const show = vi.fn();
  const get = vi.fn(async () => "clave-ficticia");
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));
  try {
    const run = Reflect.get(command, "runConnectivityCheck") ?? (async () => undefined);
    await run({ secrets: { get }, show });
    expect(get).toHaveBeenCalledWith("aura.apiKey.openai");
    expect(show).toHaveBeenCalledWith("valid");
  } finally { vi.restoreAllMocks(); }
});
