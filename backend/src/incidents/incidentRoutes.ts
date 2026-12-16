import type { FastifyInstance } from "fastify";
import { requireSession } from "../auth/requireSession";
import type { Database } from "../users/usersRepository";
import { CREDENTIAL_TYPES, type CredentialType } from "./credentialTypes";
import { createSecretIncident, listSecretIncidents, type IncidentRange } from "./incidentsRepository";

const INVALID = "Los datos de la incidencia no son válidos.";
const INVALID_RANGE = "El intervalo de fechas no es válido.";
const dateTime = { type: "string", format: "date-time" } as const;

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
      detectedAt: dateTime,
    },
  },
} as const;

const listSchema = {
  querystring: {
    type: "object", additionalProperties: false, properties: { from: dateTime, to: dateTime },
  },
  response: {
    200: {
      type: "object", required: ["incidents"], properties: {
        incidents: {
          type: "array", items: {
            type: "object", required: ["credentialType", "detectedAt"], properties: {
              credentialType: { type: "string", enum: CREDENTIAL_TYPES }, detectedAt: dateTime,
            },
          },
        },
      },
    },
  },
} as const;

/** Recepción y consulta de incidencias de secretos interceptados (RF-14, ADR-015). */
export function registerIncidentRoutes(app: FastifyInstance, { pool, now }: { pool: Database; now: () => Date }): void {
  const authenticate = requireSession({ pool, now });
  app.post<{ Body: IncidentBody }>(
    "/incidents",
    {
      schema: incidentSchema,
      // En onRequest, antes de validar el cuerpo: sin sesión responde 401, no 400.
      onRequest: authenticate,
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
  app.get<{ Querystring: Partial<IncidentRange> }>(
    "/incidents",
    { schema: listSchema, onRequest: authenticate, config: { invalidMessage: INVALID_RANGE } },
    async (request, reply) => {
      const { from, to } = request.query;
      let range: IncidentRange | undefined;
      if (from !== undefined || to !== undefined) {
        if (from === undefined || to === undefined || !(Date.parse(from) < Date.parse(to))) {
          return reply.code(400).send({ message: INVALID_RANGE });
        }
        range = { from, to };
      }
      const incidents = await listSecretIncidents(pool, request.session!.userId, range);
      return reply.header("Cache-Control", "no-store").send({
        incidents: incidents.map(({ credentialType, detectedAt }) => ({ credentialType, detectedAt: detectedAt.toISOString() })),
      });
    },
  );
}
