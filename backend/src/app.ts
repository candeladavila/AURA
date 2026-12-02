import Fastify, { type FastifyInstance } from "fastify";
import { hashPassword } from "./auth/passwords";
import { createUser, EmailAlreadyRegisteredError, type Queryable } from "./users/usersRepository";

export interface AppOptions {
  /** Conexión a la base de datos de usuarios. */
  pool: Queryable;
}

interface RegisterBody {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

/** Crea la API del backend de cuentas (ADR-002). */
export function buildApp({ pool }: AppOptions): FastifyInstance {
  const app = Fastify();

  app.post<{ Body: RegisterBody }>("/auth/register", async (request, reply) => {
    const { firstName, lastName, email, password } = request.body;
    try {
      const user = await createUser(pool, { firstName, lastName, email, passwordHash: await hashPassword(password) });
      return reply.code(201).send(user);
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        return reply.code(409).send({ message: "Ya existe una cuenta con ese correo." });
      }
      throw error;
    }
  });

  return app;
}
