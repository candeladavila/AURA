import type { FastifyInstance } from "fastify";
import type { Queryable } from "./users/usersRepository";

export interface ServerConfig {
  databaseUrl: string;
  tls: { cert: string; key: string };
  host: string;
  port: number;
}

/** Lee la configuración del entorno (backend/.env). */
export function loadConfig(_env: NodeJS.ProcessEnv): ServerConfig {
  throw new Error("No implementado");
}

/** Arranca la API solo por HTTPS. */
export async function startServer(_options: {
  pool: Queryable;
  tls: ServerConfig["tls"];
  host: string;
  port: number;
}): Promise<FastifyInstance> {
  throw new Error("No implementado");
}
