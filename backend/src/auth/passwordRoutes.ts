import type { FastifyInstance } from "fastify";
import {
  findPasswordHashById,
  inTransaction,
  isSessionActive,
  replacePasswordHash,
  revokeOtherSessions,
  type Database,
} from "../users/usersRepository";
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
      // La contraseña y las sesiones cambian juntas o no cambia ninguna. La contraseña solo se sustituye si
      // sigue siendo la verificada: si otro cambio simultáneo se adelantó, este no se aplica.
      const outcome = await inTransaction(pool, async (client) => {
        if (!(await replacePasswordHash(client, userId, currentHash, passwordHash, changedAt))) {
          // Si el otro cambio cerró esta sesión, la sesión ya no vale; si no, la contraseña actual ya no lo es.
          return (await isSessionActive(client, sessionId, changedAt)) ? "stale-password" : "closed-session";
        }
        await revokeOtherSessions(client, userId, sessionId, changedAt);
        return "changed";
      });
      if (outcome === "closed-session") return reply.code(401).send({ message: "La sesión no es válida." });
      if (outcome === "stale-password") {
        return reply.code(403).send({ message: "La contraseña actual no es correcta." });
      }
      return reply.code(204).send();
    },
  );
}
