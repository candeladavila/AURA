import type { Pool } from "pg";

export type Queryable = Pick<Pool, "query">;

/** Conexión que además permite abrir transacciones con un cliente propio. */
export type Database = Queryable & Pick<Pool, "connect">;

/**
 * Ejecuta `work` en una transacción: confirma si termina y deshace si falla, relanzando siempre el error
 * original. Si tampoco se puede deshacer, la conexión está rota y se descarta en lugar de volver al pool.
 */
export async function inTransaction<T>(db: Database, work: (client: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect();
  let brokenConnection: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      brokenConnection = rollbackError as Error;
    }
    throw error;
  } finally {
    // Con un error, pg cierra la conexión en lugar de reutilizarla.
    if (brokenConnection) client.release(brokenConnection);
    else client.release();
  }
}

export interface NewUser {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

type UserRow = { id: string; first_name: string; last_name: string; email: string };

const toUser = (row: UserRow): User => ({
  id: row.id,
  firstName: row.first_name,
  lastName: row.last_name,
  email: row.email,
});

/** Ya hay un usuario con ese correo, sin distinguir mayúsculas. */
export class EmailAlreadyRegisteredError extends Error {
  override readonly name = "EmailAlreadyRegisteredError";
}

/** Código de PostgreSQL de una clave única repetida. */
export const UNIQUE_VIOLATION = "23505";

/** El único índice único de users es el del correo (users_email_unique): su violación es un correo ya registrado. */
const toEmailConflict = (error: unknown): unknown =>
  (error as { code?: unknown }).code === UNIQUE_VIOLATION ? new EmailAlreadyRegisteredError() : error;

export async function createUser(db: Queryable, user: NewUser): Promise<User> {
  let rows: { id: string }[];
  try {
    ({ rows } = await db.query<{ id: string }>(
      `INSERT INTO users (first_name, last_name, email, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [user.firstName, user.lastName, user.email, user.passwordHash],
    ));
  } catch (error) {
    throw toEmailConflict(error);
  }
  return { id: rows[0]!.id, firstName: user.firstName, lastName: user.lastName, email: user.email };
}

export interface UserCredentials {
  id: string;
  passwordHash: string;
}

/** Busca al usuario por correo sin distinguir mayúsculas. */
export async function findCredentialsByEmail(db: Queryable, email: string): Promise<UserCredentials | undefined> {
  const { rows } = await db.query<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE lower(email) = lower($1)",
    [email],
  );
  const row = rows[0];
  return row && { id: row.id, passwordHash: row.password_hash };
}

export async function createSession(db: Queryable, userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
  await db.query("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [
    userId,
    tokenHash,
    expiresAt,
  ]);
}

/** Sesión que no se ha cerrado ni ha caducado en el instante `now`, o undefined. */
export async function findActiveSession(
  db: Queryable,
  tokenHash: string,
  now: Date,
): Promise<{ id: string; userId: string } | undefined> {
  const { rows } = await db.query<{ id: string; user_id: string }>(
    "SELECT id, user_id FROM sessions WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > $2",
    [tokenHash, now],
  );
  const row = rows[0];
  return row && { id: row.id, userId: row.user_id };
}

export async function revokeSession(db: Queryable, sessionId: string, now: Date): Promise<void> {
  await db.query("UPDATE sessions SET revoked_at = $2 WHERE id = $1", [sessionId, now]);
}

/**
 * Borra el usuario y sus sesiones (HU06). Primero las sesiones, porque su clave ajena impide borrar antes el usuario.
 * Las demás tablas con datos del usuario se borran en cascada. Debe ejecutarse dentro de `inTransaction`.
 */
export async function deleteUser(db: Queryable, userId: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
  await db.query("DELETE FROM users WHERE id = $1", [userId]);
}

export async function findUserById(db: Queryable, id: string): Promise<User | undefined> {
  const { rows } = await db.query<UserRow>(
    "SELECT id, first_name, last_name, email FROM users WHERE id = $1",
    [id],
  );
  const row = rows[0];
  return row && toUser(row);
}

export interface ProfileChanges {
  firstName?: string;
  lastName?: string;
  email?: string;
}

/**
 * Cambia en una sola sentencia los campos indicados; los que no van se conservan.
 * Lanza EmailAlreadyRegisteredError si el correo es de otra cuenta, sin distinguir mayúsculas.
 */
export async function updateUserProfile(
  db: Queryable,
  id: string,
  changes: ProfileChanges,
  now: Date,
): Promise<User | undefined> {
  let rows: UserRow[];
  try {
    ({ rows } = await db.query<UserRow>(
      `UPDATE users
       SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name),
           email = COALESCE($4, email), updated_at = $5
       WHERE id = $1
       RETURNING id, first_name, last_name, email`,
      [id, changes.firstName ?? null, changes.lastName ?? null, changes.email ?? null, now],
    ));
  } catch (error) {
    throw toEmailConflict(error);
  }
  const row = rows[0];
  return row && toUser(row);
}


/** Cierra las sesiones abiertas del usuario en el instante `now`, salvo `keepSessionId`. */
export async function revokeOtherSessions(db: Queryable, userId: string, keepSessionId: string, now: Date): Promise<void> {
  await db.query(
    "UPDATE sessions SET revoked_at = $3 WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL AND expires_at > $3",
    [userId, keepSessionId, now],
  );
}

/** Hash de la contraseña del usuario, o undefined si no existe. */
export async function findPasswordHashById(db: Queryable, userId: string): Promise<string | undefined> {
  const { rows } = await db.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [userId]);
  return rows[0]?.password_hash;
}

/** Busca al usuario por su correo, sin distinguir mayúsculas. */
export async function findUserByEmail(db: Queryable, email: string): Promise<User | undefined> {
  const { rows } = await db.query<UserRow>("SELECT id, first_name, last_name, email FROM users WHERE lower(email) = lower($1)", [email]);
  const row = rows[0];
  return row && toUser(row);
}

/** Cierra en el instante `now` todas las sesiones abiertas del usuario. */
export async function revokeAllSessions(db: Queryable, userId: string, now: Date): Promise<void> {
  await db.query(
    "UPDATE sessions SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > $2",
    [userId, now],
  );
}

/**
 * Sustituye el hash solo si sigue siendo `expectedHash`, el que se verificó. PostgreSQL bloquea la fila al
 * actualizarla y vuelve a evaluar la condición, así que de dos cambios simultáneos solo prospera uno.
 * Devuelve false si el hash ya había cambiado.
 */
export async function replacePasswordHash(
  db: Queryable,
  userId: string,
  expectedHash: string,
  passwordHash: string,
  now: Date,
): Promise<boolean> {
  const { rows } = await db.query<{ id: string }>(
    "UPDATE users SET password_hash = $3, updated_at = $4 WHERE id = $1 AND password_hash = $2 RETURNING id",
    [userId, expectedHash, passwordHash, now],
  );
  return rows.length > 0;
}

/** Si la sesión sigue abierta (sin cerrar y sin caducar) en el instante `now`. */
export async function isSessionActive(db: Queryable, sessionId: string, now: Date): Promise<boolean> {
  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM sessions WHERE id = $1 AND revoked_at IS NULL AND expires_at > $2",
    [sessionId, now],
  );
  return rows.length > 0;
}

/** Sustituye el hash de la contraseña del usuario y anota la fecha de modificación (recuperación, HU13-T02). */
export async function updatePasswordHash(db: Queryable, userId: string, passwordHash: string, now: Date): Promise<void> {
  await db.query("UPDATE users SET password_hash = $2, updated_at = $3 WHERE id = $1", [userId, passwordHash, now]);
}
