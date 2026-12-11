import type { FastifyInstance } from "fastify";
import type { PasswordResetMailer } from "../mail/passwordResetMailer";
import {
  cancelPasswordResetTokens,
  createPasswordResetToken,
  findPasswordResetUserId,
} from "../users/passwordResetRepository";
import {
  findUserByEmail,
  inTransaction,
  revokeAllSessions,
  updatePasswordHash,
  type Database,
} from "../users/usersRepository";
import { MAX_EMAIL_LENGTH } from "./authRoutes";
import { hashPassword } from "./passwords";
import { generateToken, hashToken } from "./tokens";

/** Validez del código de recuperación (contrato de HU13-T01). */
const CODE_MINUTES = 30;
const REQUESTED = "Si el correo está registrado, recibirás un código para restablecer la contraseña.";
const INVALID_CODE = "El código no es válido o ha caducado.";
const INVALID_DATA = "Los datos de recuperación no son válidos.";

interface ResetRequestBody {
  email: string;
}

interface ResetConfirmBody {
  token: string;
  newPassword: string;
}

const resetConfirmSchema = {
  body: {
    type: "object",
    required: ["token", "newPassword"],
    properties: { token: { type: "string" }, newPassword: { type: "string" } },
  },
} as const;

const resetRequestSchema = {
  body: {
    type: "object",
    required: ["email"],
    additionalProperties: false,
    properties: { email: { type: "string", format: "email", maxLength: MAX_EMAIL_LENGTH } },
  },
} as const;

/** Recuperación de contraseña con un código enviado por correo (RF-04, HU13-T02). */
export function registerPasswordResetRoutes(
  app: FastifyInstance,
  { pool, now, mailer }: { pool: Database; now: () => Date; mailer: PasswordResetMailer },
): void {
  app.post<{ Body: ResetRequestBody }>(
    "/auth/password-reset/request",
    { schema: resetRequestSchema, config: { invalidMessage: INVALID_DATA } },
    async (request, reply) => {
      // La respuesta es la misma esté o no registrado el correo: no revela qué cuentas existen.
      const user = await findUserByEmail(pool, request.body.email);
      if (user) {
        const token = generateToken();
        const requestedAt = now();
        const expiresAt = new Date(requestedAt.getTime() + CODE_MINUTES * 60_000);
        await inTransaction(pool, async (client) => {
          await cancelPasswordResetTokens(client, user.id, requestedAt);
          await createPasswordResetToken(client, user.id, hashToken(token), expiresAt);
        });
        // Sin esperar al envío: ni el tiempo de respuesta ni un fallo del correo delatan la cuenta.
        // El log solo recibe el tipo de error, nunca el mensaje, que podría llevar el correo o el código.
        mailer
          .sendPasswordReset({ to: user.email, firstName: user.firstName, token, expiresAt })
          .catch((error: unknown) => request.log.error({ err: error }, "No se pudo enviar el correo de recuperación"));
      }
      return reply.code(202).send({ message: REQUESTED });
    },
  );

  app.post<{ Body: ResetConfirmBody }>(
    "/auth/password-reset/confirm",
    { schema: resetConfirmSchema, config: { invalidMessage: INVALID_DATA } },
    async (request, reply) => {
      const userId = await findPasswordResetUserId(pool, hashToken(request.body.token));
      if (!userId) return reply.code(400).send({ message: INVALID_CODE });
      const changedAt = now();
      const passwordHash = await hashPassword(request.body.newPassword);
      // La contraseña y las sesiones cambian juntas o no cambia ninguna.
      await inTransaction(pool, async (client) => {
        await updatePasswordHash(client, userId, passwordHash, changedAt);
        await revokeAllSessions(client, userId, changedAt);
      });
      return reply.code(204).send();
    },
  );
}
