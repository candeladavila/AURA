import { createHash } from "node:crypto";
import type { DetectionMetadata } from "../masking/mask-secrets";
import { AccountApiError } from "./accountClient";

export interface SecretIncident {
  readonly credentialType: DetectionMetadata["type"];
  readonly detectedAt: string;
}

export interface QueuedIncident extends SecretIncident {
  readonly sessionHash: string;
}

interface IncidentQueue {
  list(): readonly QueuedIncident[];
  replace(entries: readonly QueuedIncident[]): Promise<void>;
}

interface IncidentSession {
  token: string;
  send(incident: SecretIncident): Promise<void>;
}

function fingerprint(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Serializa los envíos y los cambios de la cola sin bloquear la conversación. */
export function createIncidentReporter(queue: IncidentQueue, currentSession: () => Promise<IncidentSession | undefined>) {
  let pending = Promise.resolve();
  let generation = 0;

  function schedule(task: () => Promise<void>): Promise<void> {
    const operation = pending.then(task);
    pending = operation.catch(() => undefined);
    return operation;
  }

  async function deliver(sessionHash: string | undefined, additions: readonly SecretIncident[], version: number) {
    if (version !== generation) return;
    const session = await currentSession();
    const currentHash = session && fingerprint(session.token);
    const existing = queue.list();
    const valid = existing.filter((entry) => entry.sessionHash === currentHash);
    if (valid.length !== existing.length) await queue.replace(valid);
    if (!session || !currentHash || (sessionHash !== undefined && sessionHash !== currentHash)) return;

    const entries = [...valid, ...additions.map(({ credentialType, detectedAt }) => ({
      credentialType, detectedAt, sessionHash: currentHash,
    }))];
    let remainingStored = valid.length;
    for (const [index, { credentialType, detectedAt }] of entries.entries()) {
      if (version !== generation) return;
      const active = await currentSession();
      if (!active || fingerprint(active.token) !== currentHash) {
        await queue.replace([]);
        return;
      }
      if (version !== generation) return;
      try {
        await active.send({ credentialType, detectedAt });
      } catch (error) {
        const status = error instanceof AccountApiError ? error.status : 0;
        if (status === 401) {
          await queue.replace([]);
          return;
        }
        if (status === 0 || status >= 500) {
          if (version === generation) await queue.replace(entries.slice(index));
          return;
        }
      }
      if (remainingStored > 0) {
        remainingStored--;
        await queue.replace(entries.slice(index + 1, index + 1 + remainingStored));
      }
    }
  }

  return {
    report(types: readonly SecretIncident["credentialType"][], detectedAt: string): Promise<void> {
      if (types.length === 0) return Promise.resolve();
      const version = generation;
      // Captura la sesión al detectar, aunque haya operaciones pendientes.
      const hash = currentSession().then((session) => session && fingerprint(session.token)).catch(() => undefined);
      return schedule(async () => {
        const sessionHash = await hash;
        if (sessionHash !== undefined) {
          await deliver(sessionHash, [...new Set(types)].map((credentialType) => ({ credentialType, detectedAt })), version);
        }
      }).catch(() => undefined);
    },
    retry(): Promise<void> {
      const version = generation;
      return schedule(() => deliver(undefined, [], version)).catch(() => undefined);
    },
    clear(): Promise<void> {
      generation++;
      return schedule(() => queue.replace([]));
    },
    drain(): Promise<void> { return pending; },
  };
}
