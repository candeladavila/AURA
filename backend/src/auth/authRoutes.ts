import type { FastifyInstance } from "fastify";
import {
  createSession,
  createUser,
  EmailAlreadyRegisteredError,
  findActiveSession,
  findCredentialsByEmail,
  revokeSession,
  type Queryable,
} from "../users/usersRepository";
import { hashPassword, verifyAgainstDummyHash, verifyPassword } from "./passwords";
import { bearerToken, generateToken, hashToken } from "./tokens";

/** Duración de una sesión: token de corta duración, sin renovación (ADR-002). */
const SESSION_MINUTES = 60;
const MIN_PASSWORD_LENGTH = 12;
const NON_BLANK = "\\S";

interface RegisterBody {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

interface LoginBody {
  email: string;
  password: string;
}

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

const loginSchema = {
  body: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: { type: "string" },
      password: { type: "string" },
    },
  },
} as const;

/** Registro, inicio y cierre de sesión (RF-01, RF-02). Mensajes de error fijos, sin datos del usuario. */
export function registerAuthRoutes(app: FastifyInstance, { pool, now }: { pool: Queryable; now: () => Date }): void {
  app.post<{ Body: RegisterBody }>(
    "/auth/register",
    { schema: registerSchema, config: { invalidMessage: "Los datos de registro no son válidos." } },
    async (request, reply) => {
      const { firstName, lastName, email, password } = request.body;
      try {
        const passwordHash = await hashPassword(password);
        const user = await createUser(pool, { firstName, lastName, email, passwordHash });
        return reply.code(201).send(user);
      } catch (error) {
        if (error instanceof EmailAlreadyRegisteredError) {
          return reply.code(409).send({ message: "Ya existe una cuenta con ese correo." });
        }
        throw error;
      }
    },
  );

  app.post<{ Body: LoginBody }>(
    "/auth/login",
    { schema: loginSchema, config: { invalidMessage: "Los datos de inicio de sesión no son válidos." } },
    async (request, reply) => {
      const { email, password } = request.body;
      const credentials = await findCredentialsByEmail(pool, email);
      // Si el correo no existe, se comprueba igualmente un hash para no revelarlo por el tiempo de respuesta.
      const valid = credentials
        ? await verifyPassword(credentials.passwordHash, password)
        : await verifyAgainstDummyHash(password);
      if (!credentials || !valid) {
        return reply.code(401).send({ message: "Correo o contraseña incorrectos." });
      }
      const token = generateToken();
      const expiresAt = new Date(now().getTime() + SESSION_MINUTES * 60_000);
      await createSession(pool, credentials.id, hashToken(token), expiresAt);
      return reply.code(200).send({ token, expiresAt: expiresAt.toISOString() });
    },
  );

  app.post("/auth/logout", async (request, reply) => {
    const session = await findActiveSession(pool, hashToken(bearerToken(request.headers.authorization)), now());
    if (!session) {
      return reply.code(401).send({ message: "La sesión no es válida." });
    }
    await revokeSession(pool, session.id, now());
    return reply.code(204).send();
  });
}
