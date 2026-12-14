import type { FastifyInstance } from "fastify";
import { requireSession } from "../auth/requireSession";
import type { Database } from "../users/usersRepository";
import { CREDENTIAL_TYPES, type CredentialType } from "./credentialTypes";
import { createSecretIncident } from "./incidentsRepository";

const INVALID = "Los datos de la incidencia no son válidos.";

interface IncidentBody {
  credentialType: CredentialType;
  detectedAt: string;
}

const incidentSchema = {
  body: {
    type: "object",
    required: ["credentialType", "detectedAt"],
    additionalProperties: false,
    properties: {
      credentialType: { type: "string", enum: CREDENTIAL_TYPES },
      detectedAt: { type: "string", format: "date-time" },
    },
  },
} as const;

/** Recepción de las incidencias de secretos interceptados (RF-14, HU04-T02, ADR-015). */
export function registerIncidentRoutes(app: FastifyInstance, { pool, now }: { pool: Database; now: () => Date }): void {
  app.post<{ Body: IncidentBody }>(
    "/incidents",
    {
      schema: incidentSchema,
      // En onRequest, antes de validar el cuerpo: sin sesión responde 401, no 400.
      onRequest: requireSession({ pool, now }),
      config: { invalidMessage: INVALID },
    },
    async (request, reply) => {
      const detectedAt = new Date(request.body.detectedAt);
      if (detectedAt.getTime() > now().getTime()) {
        return reply.code(400).send({ message: INVALID, field: "detectedAt" });
      }
      const incident = await createSecretIncident(pool, request.session!.userId, request.body.credentialType, detectedAt);
      return reply.code(201).send({
        id: incident.id,
        credentialType: incident.credentialType,
        detectedAt: incident.detectedAt.toISOString(),
      });
    },
  );
}
