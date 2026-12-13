import type { FastifyInstance } from "fastify";
import {
  createSession,
  createUser,
  deleteUser,
  EmailAlreadyRegisteredError,
  findCredentialsByEmail,
  findPasswordHashById,
  findUserById,
  revokeSession,
  updateUserProfile,
  type ProfileChanges,
  inTransaction,
  type Database,
} from "../users/usersRepository";
import { hashPassword, verifyAgainstDummyHash, verifyPassword } from "./passwords";
import { MAX_PASSWORD_LENGTH, newPasswordSchema } from "./passwordPolicy";
import { requireSession } from "./requireSession";
import { generateToken, hashToken } from "./tokens";

/** Duración de una sesión: token de corta duración, sin renovación (ADR-002). */
const SESSION_MINUTES = 60;
/** Límites de longitud de los datos de la cuenta. Los de la contraseña están en la política. */
const MAX_NAME_LENGTH = 100;
export const MAX_EMAIL_LENGTH = 254;
const NON_BLANK = "\\S";
/** Nombre o apellidos: las mismas reglas en el registro y en la modificación de la cuenta. */
const NAME_SCHEMA = { type: "string", pattern: NON_BLANK, maxLength: MAX_NAME_LENGTH } as const;
/** Correo: las mismas reglas en el registro y en la modificación de la cuenta. */
const EMAIL_SCHEMA = { type: "string", format: "email", maxLength: MAX_EMAIL_LENGTH } as const;

/** Respuesta 409 del registro y de la modificación de la cuenta: un mismo mensaje fijo. */
const EMAIL_TAKEN_MESSAGE = "Ya existe una cuenta con ese correo.";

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

interface DeleteAccountBody {
  currentPassword: string;
}

const registerSchema = {
  body: {
    type: "object",
    required: ["firstName", "lastName", "email", "password"],
    additionalProperties: false,
    properties: {
      firstName: NAME_SCHEMA,
      lastName: NAME_SCHEMA,
      email: EMAIL_SCHEMA,
      password: newPasswordSchema,
    },
  },
} as const;

const loginSchema = {
  body: {
    type: "object",
    required: ["email", "password"],
    additionalProperties: false,
    properties: {
      email: { type: "string", maxLength: MAX_EMAIL_LENGTH },
      password: { type: "string", maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

const updateProfileSchema = {
  body: {
    type: "object",
    minProperties: 1,
    additionalProperties: false,
    properties: {
      firstName: NAME_SCHEMA,
      lastName: NAME_SCHEMA,
      email: EMAIL_SCHEMA,
    },
  },
} as const;

const deleteAccountSchema = {
  body: {
    type: "object",
    required: ["currentPassword"],
    additionalProperties: false,
    properties: {
      currentPassword: { type: "string", maxLength: MAX_PASSWORD_LENGTH },
    },
  },
} as const;

/** Registro, inicio y cierre de sesión (RF-01, RF-02). Mensajes de error fijos, sin datos del usuario. */
export function registerAuthRoutes(app: FastifyInstance, { pool, now }: { pool: Database; now: () => Date }): void {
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
          return reply.code(409).send({ message: EMAIL_TAKEN_MESSAGE });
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

  app.post("/auth/logout", { preHandler: requireSession({ pool, now }) }, async (request, reply) => {
    await revokeSession(pool, request.session!.id, now());
    return reply.code(204).send();
  });

  // Operación que exige sesión activa: la extensión la usa para saber si su token sigue valiendo.
  app.get("/auth/me", { preHandler: requireSession({ pool, now }) }, async (request, reply) => {
    const user = await findUserById(pool, request.session!.userId);
    if (!user) {
      return reply.code(401).send({ message: "La sesión no es válida." });
    }
    return reply.code(200).send(user);
  });

  // Baja de la cuenta (RF-05, HU06): con la contraseña actual, borra el usuario de la sesión y sus sesiones.
  app.delete<{ Body: DeleteAccountBody }>(
    "/auth/me",
    {
      // En onRequest, antes de validar el cuerpo: sin sesión responde 401, no 400.
      onRequest: requireSession({ pool, now }),
      schema: deleteAccountSchema,
      config: { invalidMessage: "Los datos de la baja no son válidos." },
    },
    async (request, reply) => {
      const { userId } = request.session!;
      const passwordHash = await findPasswordHashById(pool, userId);
      // 403 y no 401: la sesión sigue valiendo aunque la contraseña actual no sea correcta.
      if (!passwordHash || !(await verifyPassword(passwordHash, request.body.currentPassword))) {
        return reply.code(403).send({ message: "La contraseña actual no es correcta." });
      }
      // Las sesiones y el usuario se borran juntos o no se borra nada (HU06-T03).
      await inTransaction(pool, (client) => deleteUser(client, userId));
      return reply.code(204).send();
    },
  );

  app.patch<{ Body: ProfileChanges }>(
    "/auth/me",
    {
      // En onRequest, antes de validar el cuerpo: sin sesión responde 401, no 400.
      onRequest: requireSession({ pool, now }),
      schema: updateProfileSchema,
      config: { invalidMessage: "Los datos de la cuenta no son válidos." },
    },
    async (request, reply) => {
      try {
        const user = await updateUserProfile(pool, request.session!.userId, request.body, now());
        return reply.code(200).send(user);
      } catch (error) {
        if (error instanceof EmailAlreadyRegisteredError) {
          return reply.code(409).send({ message: EMAIL_TAKEN_MESSAGE });
        }
        throw error;
      }
    },
  );
}
