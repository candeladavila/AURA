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

/** Servidores SMTP locales: sin TLS, el correo no puede salir del equipo (ADR-013). */
const LOCAL_SMTP_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);

function isPort(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

/** Servidor SMTP opcional. Los mensajes de error nunca repiten los valores recibidos. */
function loadMailConfig(env: NodeJS.ProcessEnv): SmtpMailConfig | undefined {
  if (!env.SMTP_HOST) return undefined;
  if (!LOCAL_SMTP_HOSTS.has(env.SMTP_HOST)) {
    throw new Error(
      "SMTP_HOST debe ser 127.0.0.1, ::1 o localhost: el correo se envía sin TLS y no puede salir del equipo (ADR-013).",
    );
  }
  const port = env.SMTP_PORT === undefined ? Number.NaN : Number(env.SMTP_PORT);
  if (!isPort(port)) {
    throw new Error("SMTP_PORT debe ser un número entero entre 1 y 65535.");
  }
  if (!env.MAIL_FROM || !/^[^\s@]+@[^\s@]+$/.test(env.MAIL_FROM)) {
    throw new Error("Define MAIL_FROM con la dirección del remitente.");
  }
  return { host: env.SMTP_HOST, port, from: env.MAIL_FROM };
}

/** Lee la configuración del entorno (backend/.env). Sin TLS o sin base de datos, no arranca. */
export function loadConfig(env: NodeJS.ProcessEnv): ServerConfig {
  if (!env.DATABASE_URL) {
    throw new Error("Define DATABASE_URL con la conexión a PostgreSQL.");
  }
  if (!env.TLS_CERT_PATH || !env.TLS_KEY_PATH) {
    throw new Error("El backend solo arranca con HTTPS: define TLS_CERT_PATH y TLS_KEY_PATH.");
  }
  const port = env.PORT === undefined ? DEFAULT_PORT : Number(env.PORT);
  if (!isPort(port)) {
    throw new Error("PORT debe ser un número entero entre 1 y 65535.");
  }
  const mail = loadMailConfig(env);
  return {
    databaseUrl: env.DATABASE_URL,
    tls: { cert: readFileSync(env.TLS_CERT_PATH, "utf8"), key: readFileSync(env.TLS_KEY_PATH, "utf8") },
    host: LOCAL_HOST,
    port,
    ...(mail ? { mail } : {}),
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
