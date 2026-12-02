import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { DataType, newDb, type IMemoryDb } from "pg-mem";
import { beforeEach, describe, expect, it } from "vitest";

const MIGRATIONS_DIR = join(__dirname, "migrations");

// Hash argon2id inventado: solo tiene el formato, no corresponde a ninguna contraseña real.
const FAKE_ARGON2ID_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$ZmFrZXNhbHRmYWtlc2FsdA$ZmFrZWhhc2hmYWtlaGFzaGZha2VoYXNoZmFrZWhhc2g";

function createDatabaseFromScratch(): IMemoryDb {
  const db = newDb();
  db.public.registerFunction({
    name: "gen_random_uuid",
    returns: DataType.uuid,
    implementation: randomUUID,
    impure: true,
  });
  const migrations = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const migration of migrations) {
    db.public.none(readFileSync(join(MIGRATIONS_DIR, migration), "utf8"));
  }
  return db;
}

function insertUser(
  db: IMemoryDb,
  { email = "ada@example.com", passwordHash = FAKE_ARGON2ID_HASH } = {},
): string {
  const [row] = db.public.many(
    `INSERT INTO users (first_name, last_name, email, password_hash)
     VALUES ('Ada', 'Lovelace', '${email}', '${passwordHash}')
     RETURNING id`,
  );
  return row.id;
}

describe("esquema de la base de datos de usuarios", () => {
  let db: IMemoryDb;

  beforeEach(() => {
    db = createDatabaseFromScratch();
  });

  it("crea desde cero la tabla de usuarios con sus datos de perfil", () => {
    const id = insertUser(db);

    const [user] = db.public.many(`SELECT * FROM users WHERE id = '${id}'`);

    expect(user).toMatchObject({
      first_name: "Ada",
      last_name: "Lovelace",
      email: "ada@example.com",
      password_hash: FAKE_ARGON2ID_HASH,
    });
    expect(user.created_at).toBeInstanceOf(Date);
    expect(user.updated_at).toBeInstanceOf(Date);
  });

  it.each([
    ["una contraseña en texto plano", "contraseña-inventada-123"],
    ["un hash de otro algoritmo", "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234"],
  ])("rechaza guardar %s en lugar del hash argon2id", (_caso, passwordValue) => {
    expect(() => insertUser(db, { passwordHash: passwordValue })).toThrow(/check/i);
  });

  it("no admite dos usuarios con el mismo correo aunque cambien las mayúsculas", () => {
    insertUser(db, { email: "ada@example.com" });

    expect(() => insertUser(db, { email: "Ada@Example.com" })).toThrow(/duplicate key/i);
  });

  it("crea la tabla de sesiones vinculada al usuario", () => {
    const userId = insertUser(db);

    db.public.none(
      `INSERT INTO sessions (user_id, token_hash, expires_at)
       VALUES ('${userId}', 'hash-de-token-inventado', now() + interval '1 hour')`,
    );

    const [session] = db.public.many(`SELECT * FROM sessions WHERE user_id = '${userId}'`);
    expect(session).toMatchObject({ token_hash: "hash-de-token-inventado", revoked_at: null });
    expect(session.created_at).toBeInstanceOf(Date);
  });

  it("no admite dos sesiones con el mismo hash de token", () => {
    const userId = insertUser(db);
    const insertSession = () =>
      db.public.none(
        `INSERT INTO sessions (user_id, token_hash, expires_at)
         VALUES ('${userId}', 'hash-de-token-inventado', now() + interval '1 hour')`,
      );
    insertSession();

    expect(insertSession).toThrow(/duplicate key/i);
  });
});
