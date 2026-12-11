import type { FastifyInstance } from "fastify";
import { findPasswordHashById, inTransaction, revokeOtherSessions, updatePasswordHash, type Database } from "../users/usersRepository";
import { hashPassword, verifyPassword } from "./passwords";
import { MAX_PASSWORD_LENGTH, newPasswordSchema } from "./passwordPolicy";
import { requireSession } from "./requireSession";

interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}

const changePasswordSchema = {
  body: {
    type: "object",
    required: ["currentPassword", "newPassword"],
    additionalProperties: false,
    properties: {
      currentPassword: { type: "string", maxLength: MAX_PASSWORD_LENGTH },
      newPassword: newPasswordSchema,
    },
  },
} as const;

/** Cambio de contraseña del usuario de la sesión, que exige la actual (RF-03, HU08-T06 y T07). */
export function registerPasswordRoutes(app: FastifyInstance, { pool, now }: { pool: Database; now: () => Date }): void {
  app.put<{ Body: ChangePasswordBody }>(
    "/auth/me/password",
    {
      schema: changePasswordSchema,
      // En onRequest, antes de validar el cuerpo: sin sesión responde 401, no 400.
      onRequest: requireSession({ pool, now }),
      config: { invalidMessage: "Los datos del cambio de contraseña no son válidos." },
    },
    async (request, reply) => {
      const { id: sessionId, userId } = request.session!;
      const currentHash = await findPasswordHashById(pool, userId);
      // 403 y no 401: la sesión sigue valiendo aunque la contraseña actual no sea correcta.
      if (!currentHash || !(await verifyPassword(currentHash, request.body.currentPassword))) {
        return reply.code(403).send({ message: "La contraseña actual no es correcta." });
      }
      const changedAt = now();
      const passwordHash = await hashPassword(request.body.newPassword);
      // La contraseña y las sesiones cambian juntas o no cambia ninguna.
      await inTransaction(pool, async (client) => {
        await updatePasswordHash(client, userId, passwordHash, changedAt);
        await revokeOtherSessions(client, userId, sessionId, changedAt);
      });
      return reply.code(204).send();
    },
  );
}
