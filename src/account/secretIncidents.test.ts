import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatStore } from "../persistence/chatStore";
import { AccountClient, type Transport } from "./accountClient";
import { deleteLocalAccountData } from "./localAccountData";
import { createIncidentReporter } from "./secretIncidents";

const detectedAt = "2026-12-15T08:30:00.000Z";
const token = "token-de-sesion-sintetico";
let directory: string;
let store: ChatStore;
let path: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "aura-incidencias-"));
  path = join(directory, "aura.sqlite");
  store = await ChatStore.open(path);
});

afterEach(async () => {
  try { await store.close(); }
  finally { await rm(directory, { recursive: true, force: true }); }
});

function setup() {
  let active: string | undefined = token;
  const transport = vi.fn<Transport>(async () => ({ status: 201, body: undefined }));
  const client = new AccountClient("https://cuentas.invalid", transport);
  const currentSession = async () => {
    const current = active;
    return current ? { token: current, send: client.recordIncident.bind(client, current) } : undefined;
  };
  return { transport, currentSession, setToken: (next: string | undefined) => { active = next; } };
}

it("envía una incidencia por tipo con la fecha original y solo dos campos en el cuerpo", async () => {
  const { currentSession, transport } = setup();
  await createIncidentReporter(store.incidentQueue, currentSession)
    .report(["github-token", "aws-access-key-id", "github-token"], detectedAt);
  expect(transport.mock.calls.map(([request]) => ({
    url: request.url.href, method: request.method, auth: request.headers.authorization, body: JSON.parse(request.body!),
  }))).toStrictEqual(["github-token", "aws-access-key-id"].map((credentialType) => ({
    url: "https://cuentas.invalid/incidents", method: "POST", auth: `Bearer ${token}`, body: { credentialType, detectedAt },
  })));
  expect(store.incidentQueue.list()).toEqual([]);
});

it("permite el uso sin sesión sin enviar ni encolar", async () => {
  const { currentSession, transport, setToken } = setup();
  setToken(undefined);
  await createIncidentReporter(store.incidentQueue, currentSession).report(["github-token"], detectedAt);
  expect(transport).not.toHaveBeenCalled();
  expect(store.incidentQueue.list()).toEqual([]);
});

it("encola una incidencia si el backend se queda sin responder y permite reintentar", async () => {
  vi.useFakeTimers();
  try {
    const { currentSession, transport } = setup();
    transport.mockImplementationOnce(() => new Promise(() => {}));
    const reporter = createIncidentReporter(store.incidentQueue, currentSession);

    const reporting = reporter.report(["github-token"], detectedAt);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(transport.mock.calls[0]?.[0].signal?.aborted).toBe(true);
    await reporting;
    expect(store.incidentQueue.list()).toHaveLength(1);

    await reporter.retry();
    expect(transport).toHaveBeenCalledTimes(2);
    expect(store.incidentQueue.list()).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});

it("limita la espera al cerrar y deja de usar la cola aunque la sesión se resuelva después", async () => {
  vi.useFakeTimers();
  try {
    const { currentSession } = setup();
    let resumeSession = () => {};
    const paused = new Promise<void>((resolve) => { resumeSession = resolve; });
    const queue = { list: vi.fn(() => []), replace: vi.fn(async () => {}) };
    const reporter = createIncidentReporter(queue, async () => {
      await paused;
      return currentSession();
    });

    const retry = reporter.retry();
    const shutdown = reporter.shutdown();
    await vi.advanceTimersByTimeAsync(3_000);
    await shutdown;
    resumeSession();
    await retry;
    expect(queue.list).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it("recupera la cola de SQLite en orden y quita las entradas con respuesta 201 o 400", async () => {
  const { currentSession, transport } = setup();
  transport.mockRejectedValueOnce(new Error("detalle interno"));
  await createIncidentReporter(store.incidentQueue, currentSession).report(["github-token", "jwt"], detectedAt);
  await store.close();
  expect((await readFile(path)).includes(token)).toBe(false);
  store = await ChatStore.open(path);
  expect(store.incidentQueue.list()).toHaveLength(2);
  expect(store.incidentQueue.list()[0]?.sessionHash).toMatch(/^[a-f0-9]{64}$/);

  transport.mockClear().mockResolvedValueOnce({ status: 400, body: undefined });
  await createIncidentReporter(store.incidentQueue, currentSession).retry();
  expect(transport.mock.calls.map(([request]) => JSON.parse(request.body!))).toStrictEqual([
    { credentialType: "github-token", detectedAt }, { credentialType: "jwt", detectedAt },
  ]);
  expect(store.incidentQueue.list()).toEqual([]);
});

it.each(["otra sesión", "401", "baja"])("descarta la cola sin atribuirla a otra cuenta: %s", async (reason) => {
  const { currentSession, transport, setToken } = setup();
  const reporter = createIncidentReporter(store.incidentQueue, currentSession);
  transport.mockResolvedValueOnce({ status: 503, body: undefined });
  await reporter.report(["github-token", "jwt"], detectedAt);
  expect(store.incidentQueue.list()).toHaveLength(2);
  transport.mockClear();
  if (reason === "baja") {
    await deleteLocalAccountData({
      chats: { listChats: () => [], deleteChat: async () => undefined },
      history: store.requestHistory,
      clearPendingIncidents: reporter.clear,
    });
  } else {
    if (reason === "otra sesión") setToken("otro-token-sintetico");
    else transport.mockResolvedValueOnce({ status: 401, body: undefined });
    await reporter.retry();
  }
  expect(transport).toHaveBeenCalledTimes(reason === "401" ? 1 : 0);
  expect(store.incidentQueue.list()).toEqual([]);
});
