import type { FastifyInstance } from "fastify";
import { inTransaction, revokeOtherSessions, updatePasswordHash, type Database } from "../users/usersRepository";
import { hashPassword } from "./passwords";
import { requireSession } from "./requireSession";

interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}

const changePasswordSchema = {
  body: {
    type: "object",
    required: ["currentPassword", "newPassword"],
    properties: {
      currentPassword: { type: "string" },
      newPassword: { type: "string" },
    },
  },
} as const;

/** Cambio de contraseña del usuario de la sesión (RF-03, HU08-T06). */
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
