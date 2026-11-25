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

it("permite comprobar una clave temporal si todavía no hay una guardada", async () => {
  const show = vi.fn();
  const prompt = vi.fn(async () => "clave-temporal-inventada");
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 200 }));
  try {
    await command.runConnectivityCheck({ secrets: { get: async () => undefined }, show, prompt } as Parameters<typeof command.runConnectivityCheck>[0]);
    expect(prompt).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(show).toHaveBeenCalledWith("valid");
  } finally { vi.restoreAllMocks(); }
});
