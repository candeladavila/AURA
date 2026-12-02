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

export async function createUser(db: Queryable, user: NewUser): Promise<User> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (first_name, last_name, email, password_hash)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [user.firstName, user.lastName, user.email, user.passwordHash],
  );
  return { id: rows[0]!.id, firstName: user.firstName, lastName: user.lastName, email: user.email };
}
