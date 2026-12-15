import { createHash } from "node:crypto";
import type { IncidentQueue, SecretIncident } from "../persistence/incidentQueue";
import { AccountApiError } from "./accountClient";

interface IncidentSession {
  token: string;
  send(incident: SecretIncident): Promise<void>;
}

const SHUTDOWN_TIMEOUT_MS = 3_000;

function fingerprint(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Serializa los envíos y los cambios de la cola sin bloquear la conversación. */
export function createIncidentReporter(queue: IncidentQueue, currentSession: () => Promise<IncidentSession | undefined>) {
  let pending = Promise.resolve();
  let generation = 0;
  let stopping = false;
  let stopped = false;

  function schedule(task: () => Promise<void>): Promise<void> {
    const operation = pending.then(task);
    pending = operation.catch(() => undefined);
    return operation;
  }

  async function deliver(sessionHash: string | undefined, additions: readonly SecretIncident[], version: number) {
    if (version !== generation) return;
    const session = await currentSession();
    if (version !== generation) return;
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
      if (version !== generation) return;
      if (!active || fingerprint(active.token) !== currentHash) {
        await queue.replace([]);
        return;
      }
      try {
        await active.send({ credentialType, detectedAt });
      } catch (error) {
        if (version !== generation) return;
        const status = error instanceof AccountApiError ? error.status : 0;
        if (status === 401) {
          await queue.replace([]);
          return;
        }
        if (status === 0 || status >= 500) {
          await queue.replace(entries.slice(index));
          return;
        }
      }
      if (version !== generation) return;
      if (remainingStored > 0) {
        remainingStored--;
        await queue.replace(entries.slice(index + 1, index + 1 + remainingStored));
      }
    }
  }

  return {
    report(types: readonly SecretIncident["credentialType"][], detectedAt: string): Promise<void> {
      if (stopping || types.length === 0) return Promise.resolve();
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
      if (stopping) return Promise.resolve();
      const version = generation;
      return schedule(() => deliver(undefined, [], version)).catch(() => undefined);
    },
    clear(): Promise<void> {
      if (stopping) return Promise.resolve();
      generation++;
      return schedule(async () => {
        if (!stopped) await queue.replace([]);
      });
    },
    async shutdown(): Promise<void> {
      stopping = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SHUTDOWN_TIMEOUT_MS);
      });
      await Promise.race([pending, deadline]);
      clearTimeout(timer);
      stopped = true;
      generation++;
    },
  };
}
