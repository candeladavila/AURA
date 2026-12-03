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
