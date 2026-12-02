import Fastify, { type FastifyInstance } from "fastify";
import type { Pool } from "pg";

export interface AppOptions {
  /** Conexión a la base de datos de usuarios. */
  pool: Pick<Pool, "query">;
}

/** Crea la API del backend de cuentas (ADR-002). */
export function buildApp(_options: AppOptions): FastifyInstance {
  return Fastify();
}
