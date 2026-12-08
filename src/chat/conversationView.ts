import { randomUUID } from "node:crypto";
import { CredentialStoreUnavailableError } from "../credentials/credentialStore";
import type { CatalogEntry, ProviderView } from "../providers/providersService";
import { isAvailablePair, listPairOptions, type PairOption } from "./availablePairs";
import type { ChatSelections } from "./chatSelections";
import { sendConversation } from "./conversation";
import { conversationHtml } from "./conversationHtml";
import type { DetectionReport } from "./detectionReport";
import type { ModelPair } from "./pairChooser";
import { parseSelectorMessage } from "./selectorMessages";
import type { ChatEndpoint } from "./sendPrompt";

type SendOptions = Parameters<typeof sendConversation>[0];
type PreparedPrompt = NonNullable<SendOptions["preparedPrompt"]>;

/** Lo que necesita la conversación con selector, sin claves: solo las lee `readChatApiKeys` al enviar. */
export interface ConversationDeps {
  history: SendOptions["history"];
  providers: {
    listProviders(): Promise<readonly ProviderView[]>;
    listCatalog(): Promise<readonly CatalogEntry[]>;
    readChatApiKeys: SendOptions["readChatApiKeys"];
  };
  /** Destinos inyectados por las pruebas de integración de HU07-T03. */
  chatEndpoints?: Readonly<Record<string, string>>;
  selections: Pick<ChatSelections, "get" | "remember" | "initialPair">;
  openProviders(): unknown;
  /** Optimizador simulado por las pruebas de HU05-T05; por defecto, el de `sendConversation`. */
  optimize?: SendOptions["optimize"];
}

/** Estado de una conversación abierta. `pending` es el prompt ya guardado del último envío fallido. */
export interface ConversationSession extends ConversationDeps {
  chatId: string;
  postMessage(message: unknown): PromiseLike<boolean>;
  pending?: PreparedPrompt | undefined;
  /** Pareja mostrada en el selector. La inicial cuenta como elegida aunque el usuario no la haya cambiado. */
  shown?: ModelPair | undefined;
  /** Última lista de parejas que se pudo leer. */
  lastOptions?: PairOption[] | undefined;
  /** Actualización de la lista en curso: las siguientes esperan a que termine. */
  listUpdate?: Promise<void> | undefined;
}

const auto = { enabled: false, reason: "Disponible próximamente" };

async function readOptions(session: ConversationSession) {
  const [providers, catalog] = await Promise.all([session.providers.listProviders(), session.providers.listCatalog()]);
  const destinations = Object.fromEntries<ChatEndpoint>([
    ...catalog.flatMap(({ id, chat }) => chat ? [[id, chat] as const] : []),
    ...Object.entries(session.chatEndpoints ?? {}).map(
      ([id, url]) => [id, { url, protocol: "chat-completions" }] as const,
    ),
  ]);
  const options = listPairOptions(providers, destinations);
  session.lastOptions = options;
  return { options, destinations, catalog };
}

/** Encola una actualización de la lista para que una lectura antigua no pise a una más nueva. */
function updateList(session: ConversationSession, update: () => Promise<void>): Promise<void> {
  const next = (session.listUpdate ?? Promise.resolve()).catch(() => undefined).then(update);
  session.listUpdate = next;
  return next;
}

/** Lista para el selector. Si no se pueden leer los proveedores, usa la última leída para no dejarlo cargando. */
async function readOptionsForList(session: ConversationSession): Promise<PairOption[]> {
  try {
    return (await readOptions(session)).options;
  } catch {
    return session.lastOptions ?? [];
  }
}

async function postSelection(session: ConversationSession, options: PairOption[], keepSelection = true): Promise<void> {
  const chosen = session.selections.get(session.chatId) ?? session.shown;
  let selected: ModelPair | undefined;
  if (keepSelection && chosen) selected = isAvailablePair(chosen, options) ? chosen : undefined;
  else if (keepSelection) selected = session.selections.initialPair(session.chatId, options);
  if (selected) session.shown = selected;
  await session.postMessage({ type: "selection", pairs: options, ...(selected ? { selected } : {}), auto });
}

/** M-02 con el nombre del proveedor en el catálogo, aunque ya no esté configurado. Nunca usa su identificador. */
function unavailableMessage(catalog: readonly CatalogEntry[], pair: ModelPair): string {
  const name = catalog.find((entry) => entry.id === pair.providerId)?.name;
  if (name === undefined) return "El modelo que tenías elegido ya no está disponible. Elige otro.";
  return `${name} · ${pair.model} ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.`;
}

/** Comprueba la pareja justo antes de enviar. Si no está disponible, vacía la selección, avisa (M-02) y devuelve `undefined`. */
async function resolvePair(session: ConversationSession, pair: ModelPair): Promise<SendOptions["provider"] | undefined> {
  const { options, destinations, catalog } = await readOptions(session);
  const endpoint = destinations[pair.providerId];
  if (!isAvailablePair(pair, options) || endpoint === undefined) {
    await postSelection(session, options, false);
    await session.postMessage({ type: "unavailable", message: unavailableMessage(catalog, pair) });
    return undefined;
  }
  await session.selections.remember(session.chatId, pair);
  return { id: pair.providerId, ...endpoint };
}

/**
 * Comparación del prompt de una petición (HU05-T04): el original y, si se optimizó, el optimizado.
 * Los dos salen del historial, así que están enmascarados y nunca llevan un secreto en claro.
 */
function promptComparison(session: ConversationSession, requestId: string) {
  const message = session.history.getMaskedMessages(session.chatId)
    .find((item) => item.role === "user" && item.requestId === requestId);
  if (!message) return undefined;
  return {
    type: "comparison",
    original: message.content,
    ...(message.optimizedContent === undefined ? {} : { optimized: message.optimizedContent }),
  };
}

async function send(session: ConversationSession, pair: ModelPair, provider: SendOptions["provider"], text: string): Promise<void> {
  const pending = session.pending;
  let report: DetectionReport | undefined;
  const result = await sendConversation({
    history: session.history, chatId: session.chatId,
    text, model: pair.model, provider,
    readChatApiKeys: () => session.providers.readChatApiKeys(),
    ...(pending ? { preparedPrompt: pending } : {}),
    ...(session.optimize ? { optimize: session.optimize } : {}),
    onPrepared: async (prompt, redactedText) => {
      session.pending = prompt;
      if (!pending) {
        await session.postMessage({
          type: "accepted",
          ...(redactedText === text ? {} : { text: redactedText }),
        });
      }
    },
    onReport: (value) => { report = value; },
  });
  if (!result.ok) {
    await session.postMessage({
      type: "error", message: result.message,
      ...(session.pending ? {} : { canRetry: false }),
    });
    return;
  }
  const requestId = session.pending?.requestId;
  session.pending = undefined;
  const comparison = requestId === undefined ? undefined : promptComparison(session, requestId);
  if (comparison) await session.postMessage(comparison);
  await session.postMessage({
    type: "reply", text: result.reply,
    ...(report ? { report } : {}),
    ...(result.notice ? { notice: result.notice } : {}),
  });
}

/** Atiende un mensaje de la webview de la conversación (diseño de HU07-T01). */
export async function handleConversationMessage(message: unknown, session: ConversationSession): Promise<void> {
  const parsed = parseSelectorMessage(message);
  if (!parsed) return;
  switch (parsed.type) {
    case "ready":
      await updateList(session, async () => { await postSelection(session, await readOptionsForList(session)); });
      return;
    case "select":
      await updateList(session, async () => {
        const options = await readOptionsForList(session);
        if (isAvailablePair(parsed, options)) await session.selections.remember(session.chatId, parsed);
        await postSelection(session, options);
      });
      return;
    case "send": {
      session.pending = undefined;
      const provider = await resolvePair(session, parsed);
      if (!provider) return;
      await send(session, parsed, provider, parsed.text);
      return;
    }
    case "retry": {
      if (!session.pending) return;
      const provider = await resolvePair(session, parsed);
      if (provider) await send(session, parsed, provider, "");
      return;
    }
    case "openProviders":
      // Si no se puede abrir la vista de proveedores, la conversación sigue igual: no hay nada que avisar en el chat.
      await Promise.resolve(session.openProviders()).catch(() => undefined);
  }
}

export function registerConversationView(
  host: { registerCommand(command: string, callback: () => unknown): { dispose(): unknown } },
  deps: { open(): unknown },
): { dispose(): unknown } {
  return host.registerCommand("aura.chat.open", () => deps.open());
}

/** Conversación abierta: `refresh` vuelve a leer los proveedores y envía la lista a la webview. */
export interface OpenConversation {
  dispose(): unknown;
  refresh(): Promise<void>;
}

/** Abre un chat nuevo en la webview, con el selector de modo, proveedor y modelo. */
export async function openConversation(options: ConversationDeps & {
  webview: {
    html: string;
    postMessage(message: unknown): PromiseLike<boolean>;
    onDidReceiveMessage(listener: (message: unknown) => unknown): { dispose(): unknown };
  };
}): Promise<OpenConversation> {
  const { webview, ...deps } = options;
  const chat = await deps.history.createChat("Nuevo chat");
  webview.html = conversationHtml(randomUUID());
  const session: ConversationSession = { ...deps, chatId: chat.id, postMessage: (value) => webview.postMessage(value) };
  let sending = false;
  const listener = webview.onDidReceiveMessage(async (message) => {
    const delivers = parseSelectorMessage(message)?.type;
    const isSend = delivers === "send" || delivers === "retry";
    if (isSend && sending) return;
    if (isSend) sending = true;
    try {
      await handleConversationMessage(message, session);
    } catch (error) {
      const storageUnavailable = error instanceof CredentialStoreUnavailableError;
      if (!storageUnavailable) session.pending = undefined;
      await webview.postMessage({
        type: "error",
        message: storageUnavailable ? error.message : "No se pudo completar la petición.",
        ...(session.pending ? {} : { canRetry: false }),
      });
    } finally {
      if (isSend) sending = false;
    }
  });
  return {
    dispose: () => listener.dispose(),
    refresh: () => updateList(session, async () => { await postSelection(session, await readOptionsForList(session)); }),
  };
}
