import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import { hashPassword, verifyAgainstDummyHash, verifyPassword } from "./auth/passwords";
import { generateToken, hashToken } from "./auth/tokens";
import {
  createSession,
  createUser,
  EmailAlreadyRegisteredError,
  findActiveSession,
  findCredentialsByEmail,
  revokeSession,
  type Queryable,
} from "./users/usersRepository";

export interface AppOptions {
  /** Conexión a la base de datos de usuarios. */
  pool: Queryable;
  /** Reloj inyectable para las pruebas de caducidad. */
  now?: () => Date;
  /** Destino de los logs. Sin él, la API no registra nada. */
  logStream?: NodeJS.WritableStream;
}

interface RegisterBody {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

const SESSION_MINUTES = 60;

interface LoginBody {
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

/** Campo del cuerpo que no supera la validación, sin incluir nunca su valor. */
function invalidField(error: FastifyError): string | undefined {
  const [first] = error.validation ?? [];
  if (!first) return undefined;
  const missing = (first.params as { missingProperty?: unknown }).missingProperty;
  return typeof missing === "string" ? missing : first.instancePath.replace(/^\//, "");
}

/** Crea la API del backend de cuentas (ADR-002). */
export function buildApp({ pool, now = () => new Date() }: AppOptions): FastifyInstance {
  // Sin conversión de tipos: un número no se acepta como correo ni como contraseña.
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false } } });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      const { invalidMessage } = request.routeOptions.config as { invalidMessage?: string };
      return reply.code(400).send({ message: invalidMessage, field: invalidField(error) });
    }
    throw error;
  });

  app.post<{ Body: RegisterBody }>("/auth/register",
    { schema: registerSchema, config: { invalidMessage: "Los datos de registro no son válidos." } }, async (request, reply) => {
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

  app.post<{ Body: LoginBody }>(
    "/auth/login",
    { schema: loginSchema, config: { invalidMessage: "Los datos de inicio de sesión no son válidos." } },
    async (request, reply) => {
    const { email, password } = request.body;
    const credentials = await findCredentialsByEmail(pool, email);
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
  });

  app.post("/auth/logout", async (request, reply) => {
    const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const session = await findActiveSession(pool, hashToken(token), now());
    if (!session) {
      return reply.code(401).send({ message: "La sesión no es válida." });
    }
    await revokeSession(pool, session.id, now());
    return reply.code(204).send();
  });

  return app;
}
