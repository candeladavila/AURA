import Fastify, { type FastifyError, type FastifyInstance, type FastifyServerOptions } from "fastify";
import { registerAuthRoutes } from "./auth/authRoutes";
import { registerPasswordResetRoutes } from "./auth/passwordResetRoutes";
import { registerPasswordRoutes } from "./auth/passwordRoutes";
import { registerIncidentRoutes } from "./incidents/incidentRoutes";
import type { PasswordResetMailer } from "./mail/passwordResetMailer";
import type { Database } from "./users/usersRepository";

export interface AppOptions {
  /** Conexión a la base de datos de usuarios. */
  pool: Database;
  /** Reloj inyectable para las pruebas de caducidad. */
  now?: () => Date;
  /** Destino de los logs. Sin él, la API no registra nada. */
  logStream?: NodeJS.WritableStream;
  /** Certificado y clave TLS. Con ellos, el servidor solo acepta HTTPS. */
  https?: { cert: string; key: string };
  /** Envío del correo de recuperación (ADR-013). Sin él, no se registran las rutas de recuperación. */
  mailer?: PasswordResetMailer;
}

/** Campo del cuerpo que no supera la validación, sin incluir nunca su valor. */
function invalidField(error: FastifyError): string | undefined {
  const [first] = error.validation ?? [];
  if (!first) return undefined;
  const missing = (first.params as { missingProperty?: unknown }).missingProperty;
  return typeof missing === "string" ? missing : first.instancePath.replace(/^\//, "");
}

const UNKNOWN_ROUTE = "(ruta desconocida)";

/**
 * Logs con solo método, ruta y código: nunca cuerpos, cabeceras ni el mensaje o el DETAIL
 * de un error, que pueden incluir contraseñas, tokens o hashes (RNF-02).
 */
function safeLogger(stream: NodeJS.WritableStream): NonNullable<FastifyServerOptions["logger"]> {
  const serializers = {
    // El patrón de la ruta, nunca la URL recibida: la consulta puede llevar datos sensibles por error.
    req: (request: { method: string; routeOptions?: { url?: string } }) => ({
      method: request.method,
      url: request.routeOptions?.url ?? UNKNOWN_ROUTE,
    }),
    res: (response: { statusCode: number }) => ({ statusCode: response.statusCode }),
    err: (error: { name?: string; code?: unknown }) => ({ type: error.name, code: error.code }),
  };
  // Los tipos de Fastify exigen que el serializador de errores devuelva el mensaje; aquí se omite a propósito.
  return { stream, serializers } as unknown as NonNullable<FastifyServerOptions["logger"]>;
}

/** Crea la API del backend de cuentas (ADR-002). */
export function buildApp({ pool, now = () => new Date(), logStream, https, mailer }: AppOptions): FastifyInstance {
  // Con `https`, Fastify crea un servidor https.Server; la API de rutas es la misma.
  const app = Fastify({
    // Sin conversión de tipos: un número no se acepta como correo ni como contraseña.
    // Sin borrar campos de más: los esquemas con additionalProperties: false los rechazan con 400.
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
    logger: logStream ? safeLogger(logStream) : false,
    ...(https ? { https } : {}),
  }) as unknown as FastifyInstance;

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      const { invalidMessage } = request.routeOptions.config as { invalidMessage?: string };
      const field = invalidField(error);
      return reply.code(400).send(field ? { message: invalidMessage, field } : { message: invalidMessage });
    }
    // JSON roto, cuerpo vacío o demasiado grande: error del cliente con su código, sin registrarlo como interno.
    if (error.statusCode && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ message: "La petición no es válida." });
    }
    // Nunca se devuelve ni se registra el mensaje o el DETAIL del error original.
    request.log.error({ err: error }, "Error interno");
    return reply.code(500).send({ message: "Se ha producido un error interno." });
  });

  // El 404 por defecto de Fastify registra la URL recibida; este no.
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: "La ruta no existe." }));

  registerAuthRoutes(app, { pool, now });
  registerPasswordRoutes(app, { pool, now });
  registerIncidentRoutes(app, { pool, now });
  // Sin envío de correo configurado no hay recuperación: nunca se escribe el código en un log (RNF-02).
  if (mailer) registerPasswordResetRoutes(app, { pool, now, mailer });

  return app;
}
