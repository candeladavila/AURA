import type { FastifyInstance } from "fastify";
import type { PasswordResetMailer } from "../mail/passwordResetMailer";
import {
  cancelPasswordResetTokens,
  claimPasswordResetToken,
  createPasswordResetToken,
  hasRecentPasswordResetToken,
  isPasswordResetTokenValid,
} from "../users/passwordResetRepository";
import {
  findUserByEmail,
  inTransaction,
  UNIQUE_VIOLATION,
  revokeAllSessions,
  updatePasswordHash,
  type Database,
} from "../users/usersRepository";
import { MAX_EMAIL_LENGTH } from "./authRoutes";
import { hashPassword } from "./passwords";
import { newPasswordSchema } from "./passwordPolicy";
import { generateToken, hashToken } from "./tokens";

/** Validez del código de recuperación (contrato de HU13-T01). */
const CODE_MINUTES = 30;
/** Espera mínima entre dos códigos del mismo usuario: limita los correos que se le pueden enviar. */
const CODE_WAIT_SECONDS = 60;
/** Límite del código recibido: el real tiene 43 caracteres; esto solo evita cuerpos enormes. */
const MAX_CODE_LENGTH = 256;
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
    additionalProperties: false,
    // La política se valida aquí, antes de consultar el código (contrato de HU13-T01).
    properties: { token: { type: "string", maxLength: MAX_CODE_LENGTH }, newPassword: newPasswordSchema },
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
      // La respuesta es la misma esté o no registrado el correo: no revela qué cuentas existen. Solo se busca
      // al usuario, que se hace en los dos casos; emitir el código y enviarlo ocurre después de responder, así
      // que ni el tiempo de respuesta ni un fallo (aunque sea síncrono) delatan la cuenta.
      const user = await findUserByEmail(pool, request.body.email);
      if (user) {
        const requestedAt = now();
        void Promise.resolve()
          .then(async () => {
            const token = generateToken();
            const expiresAt = new Date(requestedAt.getTime() + CODE_MINUTES * 60_000);
            const issued = await inTransaction(pool, async (client) => {
              // Con un código de hace menos de un minuto no se emite otro: nadie puede llenar el buzón del
              // usuario ni anular su código pidiendo uno tras otro. La respuesta no cambia.
              const since = new Date(requestedAt.getTime() - CODE_WAIT_SECONDS * 1000);
              if (await hasRecentPasswordResetToken(client, user.id, since)) return false;
              await cancelPasswordResetTokens(client, user.id, requestedAt);
              await createPasswordResetToken(client, user.id, hashToken(token), requestedAt, expiresAt);
              return true;
            }).catch((error: unknown) => {
              // Otra solicitud simultánea ya emitió el código (índice de un código sin usar por usuario):
              // es un resultado esperado, no un error que registrar.
              if ((error as { code?: unknown } | null)?.code === UNIQUE_VIOLATION) return false;
              throw error;
            });
            if (!issued) return;
            await mailer.sendPasswordReset({ to: user.email, firstName: user.firstName, token, expiresAt });
          })
          // El log solo recibe el tipo de error, nunca el mensaje, que podría llevar el correo o el código.
          .catch((error: unknown) => request.log.error({ err: error }, "No se pudo enviar el correo de recuperación"));
      }
      return reply.code(202).send({ message: REQUESTED });
    },
  );

  app.post<{ Body: ResetConfirmBody }>(
    "/auth/password-reset/confirm",
    { schema: resetConfirmSchema, config: { invalidMessage: INVALID_DATA } },
    async (request, reply) => {
      const changedAt = now();
      const tokenHash = hashToken(request.body.token);
      // Antes del hash argon2, que es caro: un código inventado o caducado no debe costar CPU.
      if (!(await isPasswordResetTokenValid(pool, tokenHash, changedAt))) {
        return reply.code(400).send({ message: INVALID_CODE });
      }
      const passwordHash = await hashPassword(request.body.newPassword);
      // El código, la contraseña y las sesiones cambian juntos o no cambia ninguno.
      const changed = await inTransaction(pool, async (client) => {
        const userId = await claimPasswordResetToken(client, tokenHash, changedAt);
        if (!userId) return false;
        await updatePasswordHash(client, userId, passwordHash, changedAt);
        await revokeAllSessions(client, userId, changedAt);
        return true;
      });
      // El mismo mensaje para un código inventado, usado, anulado o caducado: no revela si existió.
      if (!changed) return reply.code(400).send({ message: INVALID_CODE });
      return reply.code(204).send();
    },
  );
}
