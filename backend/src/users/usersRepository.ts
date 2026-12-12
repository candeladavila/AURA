import type { Pool } from "pg";

export type Queryable = Pick<Pool, "query">;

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

const UNIQUE_VIOLATION = "23505";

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
    // El único índice único de users es el del correo (users_email_unique).
    if ((error as { code?: unknown }).code === UNIQUE_VIOLATION) throw new EmailAlreadyRegisteredError();
    throw error;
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
 * Hacerlo en una transacción es parte de HU06-T03.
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
}

/** Cambia en una sola sentencia los campos indicados; los que no van se conservan. */
export async function updateUserProfile(
  db: Queryable,
  id: string,
  changes: ProfileChanges,
  now: Date,
): Promise<User | undefined> {
  const { rows } = await db.query<UserRow>(
    `UPDATE users
     SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name), updated_at = $4
     WHERE id = $1
     RETURNING id, first_name, last_name, email`,
    [id, changes.firstName ?? null, changes.lastName ?? null, now],
  );
  const row = rows[0];
  return row && toUser(row);
}

/** Hash de la contraseña del usuario, o undefined si no existe. */
export async function findPasswordHashById(db: Queryable, userId: string): Promise<string | undefined> {
  const { rows } = await db.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [userId]);
  return rows[0]?.password_hash;
}
