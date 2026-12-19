import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./passwords";

// Contraseñas inventadas: ninguna corresponde a una cuenta real.
const PASSWORD = "contraseña-inventada-segura";

describe("verificación de la contraseña contra su hash (CP-01)", () => {
  it("acepta la contraseña correcta", async () => {
    const passwordHash = await hashPassword(PASSWORD);

    await expect(verifyPassword(passwordHash, PASSWORD)).resolves.toBe(true);
  });

  it.each(["otra-contraseña-inventada", "Contraseña-inventada-segura", ""])("rechaza una contraseña distinta (%j)", async (other) => {
    const passwordHash = await hashPassword(PASSWORD);

    await expect(verifyPassword(passwordHash, other)).resolves.toBe(false);
  });

  it("genera un hash distinto cada vez para la misma contraseña", async () => {
    await expect(hashPassword(PASSWORD)).resolves.not.toBe(await hashPassword(PASSWORD));
  });
});
