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
