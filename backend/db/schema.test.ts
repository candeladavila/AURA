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

  describe("códigos de recuperación de contraseña (HU13-T02)", () => {
    const insertResetToken = (userId: string, tokenHash = "hash-de-codigo-inventado") =>
      db.public.none(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ('${userId}', '${tokenHash}', now() + interval '30 minutes')`,
      );

    it("crea la tabla de códigos vinculada al usuario, sin usar al crearse (M-01)", () => {
      const userId = insertUser(db);

      insertResetToken(userId);

      const [token] = db.public.many(`SELECT * FROM password_reset_tokens WHERE user_id = '${userId}'`);
      expect(token).toMatchObject({ token_hash: "hash-de-codigo-inventado", used_at: null });
      expect(token.id).toEqual(expect.any(String));
      expect(token.created_at).toBeInstanceOf(Date);
      expect(token.expires_at).toBeInstanceOf(Date);
    });

    it("no admite dos códigos con el mismo hash (M-01)", () => {
      const userId = insertUser(db);
      insertResetToken(userId);

      expect(() => insertResetToken(userId)).toThrow(/duplicate key/i);
    });

    it("no admite dos códigos sin usar del mismo usuario (revisión de la #207)", () => {
      const userId = insertUser(db);
      insertResetToken(userId);

      expect(() => insertResetToken(userId, "hash-de-otro-codigo")).toThrow(/duplicate key/i);
    });

    it("admite un código nuevo cuando el anterior ya está usado o anulado (revisión de la #207)", () => {
      const userId = insertUser(db);
      insertResetToken(userId);
      db.public.none("UPDATE password_reset_tokens SET used_at = now()");

      expect(() => insertResetToken(userId, "hash-de-otro-codigo")).not.toThrow();
    });

    it("borra los códigos del usuario al borrar el usuario (M-02)", () => {
      const userId = insertUser(db);
      const otherId = insertUser(db, { email: "otra@example.com" });
      insertResetToken(userId);
      insertResetToken(otherId, "hash-de-otro-codigo");

      db.public.none(`DELETE FROM users WHERE id = '${userId}'`);

      expect(db.public.many("SELECT token_hash FROM password_reset_tokens")).toEqual([
        { token_hash: "hash-de-otro-codigo" },
      ]);
    });
  });

  describe("incidencias de secretos (HU04-T02)", () => {
    const insertIncident = (userId: string, credentialType = "github-token") =>
      db.public.none(
        `INSERT INTO secret_incidents (user_id, credential_type, detected_at)
         VALUES ('${userId}', '${credentialType}', '2026-12-14T10:30:00.000Z')`,
      );

    it("crea la tabla de incidencias vinculada al usuario, con el tipo y la fecha y hora", () => {
      const userId = insertUser(db);

      insertIncident(userId);

      const [incident] = db.public.many(`SELECT * FROM secret_incidents WHERE user_id = '${userId}'`);
      expect(incident).toMatchObject({ credential_type: "github-token" });
      expect(incident.id).toEqual(expect.any(String));
      expect(incident.detected_at).toEqual(new Date("2026-12-14T10:30:00.000Z"));
    });

    it("no admite una incidencia sin usuario existente", () => {
      expect(() => insertIncident(randomUUID())).toThrow(/foreign key/i);
    });

    it("borra las incidencias del usuario al borrar el usuario, sin dejar huérfanas", () => {
      const userId = insertUser(db);
      const otherId = insertUser(db, { email: "otra@example.com" });
      insertIncident(userId);
      insertIncident(userId, "jwt");
      insertIncident(otherId, "openai-api-key");

      db.public.none(`DELETE FROM users WHERE id = '${userId}'`);

      expect(db.public.many("SELECT user_id, credential_type FROM secret_incidents")).toEqual([
        { user_id: otherId, credential_type: "openai-api-key" },
      ]);
    });
  });
});
