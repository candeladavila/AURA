import type { FastifyReply, FastifyRequest } from "fastify";
import { findActiveSession, type Queryable } from "../users/usersRepository";
import { bearerToken, hashToken } from "./tokens";

declare module "fastify" {
  interface FastifyRequest {
    /** Sesión activa de la petición, si ha pasado por requireSession. */
    session?: { id: string; userId: string };
  }
}

/**
 * Pre-handler de las operaciones que exigen sesión activa (RNF-05): sin un token
 * válido, sin caducar y sin revocar, responde 401 y no ejecuta la operación.
 */
export function requireSession({ pool, now }: { pool: Queryable; now: () => Date }) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const session = await findActiveSession(pool, hashToken(bearerToken(request.headers.authorization)), now());
    if (!session) {
      await reply.code(401).send({ message: "La sesión no es válida." });
      return;
    }
    request.session = session;
  };
}
