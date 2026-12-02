import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import { hashPassword } from "./auth/passwords";
import { createUser, EmailAlreadyRegisteredError, type Queryable } from "./users/usersRepository";

export interface AppOptions {
  /** Conexión a la base de datos de usuarios. */
  pool: Queryable;
  /** Reloj inyectable para las pruebas de caducidad. */
  now?: () => Date;
}

interface RegisterBody {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

const NON_BLANK = "\\S";
const MIN_PASSWORD_LENGTH = 12;

const registerSchema = {
  body: {
    type: "object",
    required: ["firstName", "lastName", "email", "password"],
    properties: {
      firstName: { type: "string", pattern: NON_BLANK },
      lastName: { type: "string", pattern: NON_BLANK },
      email: { type: "string", format: "email" },
      password: { type: "string", minLength: MIN_PASSWORD_LENGTH },
    },
  },
} as const;

/** Campo del cuerpo que no supera la validación, sin incluir nunca su valor. */
function invalidField(error: FastifyError): string | undefined {
  const [first] = error.validation ?? [];
  if (!first) return undefined;
  const missing = (first.params as { missingProperty?: unknown }).missingProperty;
  return typeof missing === "string" ? missing : first.instancePath.replace(/^\//, "");
}

/** Crea la API del backend de cuentas (ADR-002). */
export function buildApp({ pool }: AppOptions): FastifyInstance {
  const app = Fastify();

  app.setErrorHandler((error: FastifyError, _request, reply) => {
    if (error.validation) {
      return reply.code(400).send({ message: "Los datos de registro no son válidos.", field: invalidField(error) });
    }
    throw error;
  });

  app.post<{ Body: RegisterBody }>("/auth/register", { schema: registerSchema }, async (request, reply) => {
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
