import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DataType, newDb, type IMemoryDb } from "pg-mem";
import type { Pool } from "pg";

const MIGRATIONS_DIR = join(__dirname, "..", "db", "migrations");

/** Base de datos en memoria creada desde cero con las migraciones del backend. */
export function createTestDatabase(): { db: IMemoryDb; pool: Pool } {
  const db = newDb();
  db.public.registerFunction({
    name: "gen_random_uuid",
    returns: DataType.uuid,
    implementation: randomUUID,
    impure: true,
  });
  for (const migration of readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql")).sort()) {
    db.public.none(readFileSync(join(MIGRATIONS_DIR, migration), "utf8"));
  }
  const { Pool: MemoryPool } = db.adapters.createPg();
  return { db, pool: new MemoryPool() as Pool };
}
