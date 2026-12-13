import { readFileSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app";
import { createSmtpPasswordResetMailer, type SmtpMailConfig } from "./mail/smtpPasswordResetMailer";
import type { Database } from "./users/usersRepository";

export interface ServerConfig {
  databaseUrl: string;
  tls: { cert: string; key: string };
  host: string;
  port: number;
  /** Servidor SMTP del correo de recuperación. Sin él, no hay rutas de recuperación (ADR-013). */
  mail?: SmtpMailConfig;
}

const DEFAULT_PORT = 8443;
/** Solo escucha en el equipo local (ADR-002). */
const LOCAL_HOST = "127.0.0.1";

/** Lee la configuración del entorno (backend/.env). Sin TLS o sin base de datos, no arranca. */
export function loadConfig(env: NodeJS.ProcessEnv): ServerConfig {
  if (!env.DATABASE_URL) {
    throw new Error("Define DATABASE_URL con la conexión a PostgreSQL.");
  }
  if (!env.TLS_CERT_PATH || !env.TLS_KEY_PATH) {
    throw new Error("El backend solo arranca con HTTPS: define TLS_CERT_PATH y TLS_KEY_PATH.");
  }
  const port = env.PORT === undefined ? DEFAULT_PORT : Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT debe ser un número entero entre 1 y 65535.");
  }
  return {
    databaseUrl: env.DATABASE_URL,
    tls: { cert: readFileSync(env.TLS_CERT_PATH, "utf8"), key: readFileSync(env.TLS_KEY_PATH, "utf8") },
    host: LOCAL_HOST,
    port,
    ...(env.SMTP_HOST ? { mail: { host: env.SMTP_HOST, port: Number(env.SMTP_PORT), from: env.MAIL_FROM ?? "" } } : {}),
  };
}

/** Arranca la API solo por HTTPS: no hay ningún puerto HTTP sin cifrar (RNF-03). */
export async function startServer(options: {
  pool: Database;
  tls: ServerConfig["tls"];
  host: string;
  port: number;
  logStream?: NodeJS.WritableStream;
  /** Servidor SMTP del correo de recuperación (ADR-013). */
  mail?: SmtpMailConfig;
}): Promise<FastifyInstance> {
  const { pool, tls, host, port, logStream, mail } = options;
  const app = buildApp({
    pool,
    https: tls,
    ...(logStream ? { logStream } : {}),
    ...(mail ? { mailer: createSmtpPasswordResetMailer(mail) } : {}),
  });
  await app.listen({ host, port });
  return app;
}
