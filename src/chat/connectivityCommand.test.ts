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

it("cancela sin realizar una petición ni mostrar un error", async () => {
  const show = vi.fn();
  const fetchMock = vi.spyOn(globalThis, "fetch");
  try {
    await command.runConnectivityCheck({ secrets: { get: async () => undefined }, show, prompt: async () => undefined });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  } finally { vi.restoreAllMocks(); }
});

it("informa de un fallo del almacén sin revelar su contenido", async () => {
  const show = vi.fn();
  await command.runConnectivityCheck({ secrets: { get: async () => { throw new Error("clave-ficticia"); } }, show });
  expect(show).toHaveBeenCalledExactlyOnceWith("credential_error");
});

it("distingue la clave temporal vacía y no realiza la petición", async () => {
  const show = vi.fn();
  const transport = vi.spyOn(globalThis, "fetch");
  try {
    await command.runConnectivityCheck({ secrets: { get: async () => undefined }, prompt: async () => "  ", show });
    expect(show).toHaveBeenCalledExactlyOnceWith("empty_key");
    expect(transport).not.toHaveBeenCalled();
  } finally { vi.restoreAllMocks(); }
});

it("no expone la clave en mensajes ni en consola cuando falla la red", async () => {
  const key = "clave-inventada-para-diagnostico";
  const show = vi.fn();
  const logs = ["log", "error", "warn", "info", "debug"] as const;
  const spies = logs.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error(key));
  try {
    await command.runConnectivityCheck({ secrets: { get: async () => key }, show });
    expect(show).toHaveBeenCalledExactlyOnceWith("network_error");
    expect(JSON.stringify([show.mock.calls, ...spies.map((spy) => spy.mock.calls)])).not.toContain(key);
  } finally { vi.restoreAllMocks(); }
});
