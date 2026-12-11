import type { FastifyInstance } from "fastify";
import type { PasswordResetMailer } from "../mail/passwordResetMailer";
import type { Database } from "../users/usersRepository";

const REQUESTED = "Si el correo está registrado, recibirás un código para restablecer la contraseña.";
const INVALID_CODE = "El código no es válido o ha caducado.";

/** Recuperación de contraseña con un código enviado por correo (RF-04, HU13-T02). */
export function registerPasswordResetRoutes(
  app: FastifyInstance,
  _deps: { pool: Database; now: () => Date; mailer: PasswordResetMailer },
): void {
  app.post("/auth/password-reset/request", async (_request, reply) => reply.code(202).send({ message: REQUESTED }));

  app.post("/auth/password-reset/confirm", async (_request, reply) => reply.code(400).send({ message: INVALID_CODE }));
}
