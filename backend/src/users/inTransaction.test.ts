import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { inTransaction } from "./usersRepository";

/** Base de datos simulada cuyo cliente falla en las sentencias indicadas (revisión de Carlos en la #193). */
function databaseFailingOn(failing: Record<string, Error>) {
  const release = vi.fn();
  const client = {
    query: vi.fn(async (text: string) => {
      if (failing[text]) throw failing[text];
      return { rows: [] };
    }),
    release,
  };
  return { db: { query: vi.fn(), connect: vi.fn(async () => client) } as unknown as Pool, release };
}

describe("inTransaction ante fallos de la conexión", () => {
  it("si el trabajo falla, deshace, relanza su error y devuelve la conexión al pool", async () => {
    const { db, release } = databaseFailingOn({});

    await expect(inTransaction(db, async () => { throw new Error("fallo del trabajo"); })).rejects.toThrow("fallo del trabajo");
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith();
  });

  it("si también falla el ROLLBACK, relanza el error original y descarta la conexión", async () => {
    const lostConnection = new Error("Connection terminated");
    const { db, release } = databaseFailingOn({ ROLLBACK: lostConnection });

    await expect(inTransaction(db, async () => { throw new Error("fallo del trabajo"); })).rejects.toThrow("fallo del trabajo");
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(lostConnection);
  });
});
