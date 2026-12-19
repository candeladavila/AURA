import { randomUUID } from "node:crypto";
import { CredentialStoreUnavailableError } from "../credentials/credentialStore";
import type { CatalogEntry, ProviderView } from "../providers/providersService";
import { isAvailablePair, listPairOptions, type PairOption } from "./availablePairs";
import type { ChatSelections } from "./chatSelections";
import { sendConversation, type Route } from "./conversation";
import { conversationHtml } from "./conversationHtml";
import type { DetectionReport } from "./detectionReport";
import { resolveAutoPair, type ChoosePair, type ModelPair } from "./pairChooser";
import type { ProviderUsageNotice } from "./providerUsage";
import { parseSelectorMessage, type ManageChatAction, type SavedChatAction } from "./selectorMessages";
import { chatGptSubscriptionEndpoint, chatGptSubscriptionId, type ChatEndpoint } from "./sendPrompt";
import type { ChatGptPlan } from "../providers/chatGptPlan";

type SendOptions = Parameters<typeof sendConversation>[0];
type PreparedPrompt = NonNullable<SendOptions["preparedPrompt"]>;

/** Lo que necesita la conversación con selector, sin claves: solo las lee `readChatApiKeys` al enviar. */
export interface ConversationDeps {
  reportIncidents?: SendOptions["reportIncidents"];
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
  subscription?: Pick<ChatGptPlan, "view" | "accessToken" | "protectedValues">;
  manageSubscription?(): unknown;
  /** Enrutador del modo Auto (HU12-T02). Sin él, el modo Auto aparece desactivado. */
  choosePair?: ChoosePair;
  /** Ajuste experimental del modo Auto, leído cada vez (#122). Sin él, el modo Auto se ofrece si hay enrutador. */
  isAutoEnabled?: () => boolean;
  /** Optimizador simulado por las pruebas de HU05-T05; por defecto, el de `sendConversation`. */
  optimize?: SendOptions["optimize"];
}

/** Estado de una conversación abierta. `pending` es el prompt ya guardado del último envío fallido. */
export interface ConversationSession extends ConversationDeps {
  chatId: string | undefined;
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
const autoExperimentalOff = { enabled: false, reason: "Experimental: actívalo en Ajustes (aura.routing.experimental)." };

/** El enrutador, solo si el modo Auto está disponible ahora: hay enrutador y el ajuste experimental lo permite. */
function activeRouter(session: ConversationSession): ChoosePair | undefined {
  return session.choosePair && (session.isAutoEnabled?.() ?? true) ? session.choosePair : undefined;
}

function autoState(session: ConversationSession) {
  if (!session.choosePair) return auto;
  return activeRouter(session) ? { enabled: true } : autoExperimentalOff;
}

async function readOptions(session: ConversationSession) {
  const [providers, configuredCatalog, subscription] = await Promise.all([
    session.providers.listProviders(),
    session.providers.listCatalog(),
    session.subscription?.view().catch(() => undefined),
  ]);
  const catalog = [...configuredCatalog];
  if (subscription) catalog.push({
    id: chatGptSubscriptionId, name: "Suscripción ChatGPT",
    models: subscription.models.map(({ id }) => id), chat: chatGptSubscriptionEndpoint,
  });
  const destinations = Object.fromEntries<ChatEndpoint>([
    ...catalog.flatMap(({ id, chat }) => chat ? [[id, chat] as const] : []),
    ...Object.entries(session.chatEndpoints ?? {}).map(
      ([id, url]) => [id, { url, protocol: "chat-completions" }] as const,
    ),
  ]);
  const options = listPairOptions(providers, destinations);
  if (subscription) {
    for (const { id, label } of subscription.models) {
      options.push({ providerId: chatGptSubscriptionId, providerName: "Suscripción ChatGPT", model: id, modelLabel: label, available: true });
    }
  }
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
  const saved = session.chatId === undefined ? undefined : session.selections.get(session.chatId);
  const chosen = saved ?? session.shown;
  let selected: ModelPair | undefined;
  if (keepSelection && chosen) selected = isAvailablePair(chosen, options) ? chosen : undefined;
  else if (keepSelection) selected = session.selections.initialPair(session.chatId, options);
  if (selected) session.shown = selected;
  await session.postMessage({
    type: "selection", pairs: options, ...(selected ? { selected } : {}),
    auto: autoState(session),
  });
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
  return { id: pair.providerId, ...endpoint };
}

/**
 * Enrutado del modo Auto (HU12-T02): el enrutador recibe el original enmascarado y las parejas disponibles.
 * Si no decide, falla o elige una pareja sin destino, se usa la pareja manual (ADR-006).
 */
function autoRoute(session: ConversationSession, choose: ChoosePair, manual: ModelPair, provider: SendOptions["provider"]): Route {
  return async (maskedPrompt) => {
    const { options, destinations } = await readOptions(session);
    const available = options.filter((option) => option.available && option.providerId !== chatGptSubscriptionId)
      .map(({ providerId, model }) => ({ providerId, model }));
    const { pair, level } = await resolveAutoPair(choose, maskedPrompt, available, manual);
    const endpoint = destinations[pair.providerId];
    if (!endpoint) return { provider, model: manual.model };
    return { provider: { id: pair.providerId, ...endpoint }, model: pair.model, ...(level === undefined ? {} : { level }) };
  };
}

/** Nombre del proveedor para indicar en la conversación a qué pareja se envió. */
function providerName(session: ConversationSession, providerId: string): string {
  return session.lastOptions?.find((option) => option.providerId === providerId)?.providerName ?? providerId;
}

async function send(
  session: ConversationSession, pair: ModelPair, provider: SendOptions["provider"], text: string, mode?: "auto",
): Promise<void> {
  const chatId = session.chatId ?? (await session.history.createChat("Nuevo chat")).id;
  session.chatId = chatId;
  await session.selections.remember(chatId, pair);
  const pending = session.pending;
  const router = pair.providerId === chatGptSubscriptionId ? undefined : activeRouter(session);
  let report: DetectionReport | undefined;
  let sent: { original: string; optimized?: string } | undefined;
  let usage: { usedPair: ModelPair; notice: ProviderUsageNotice } | undefined;
  const result = await sendConversation({
    history: session.history, chatId,
    text, model: pair.model, provider,
    readChatApiKeys: () => session.providers.readChatApiKeys(),
    ...(session.subscription ? { subscription: session.subscription } : {}),
    ...(session.reportIncidents ? { reportIncidents: session.reportIncidents } : {}),
    ...(pending ? { preparedPrompt: pending } : {}),
    ...(session.optimize ? { optimize: session.optimize } : {}),
    ...(mode === "auto" && router ? { route: autoRoute(session, router, pair, provider) } : {}),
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
    onSent: (value) => { sent = value; },
    onUsage: (usedPair, notice) => { usage = { usedPair, notice }; },
  });
  if (usage) {
    await session.postMessage({
      type: "providerUsage", providerName: providerName(session, usage.usedPair.providerId),
      model: usage.usedPair.model, notice: usage.notice,
    });
  }
  if (!result.ok) {
    await session.postMessage({
      type: "error", message: result.message,
      ...(session.pending ? {} : { canRetry: false }),
    });
    return;
  }
  session.pending = undefined;
  // Comparación de HU05-T04: lo que se envió de verdad, ya enmascarado, nunca un secreto en claro.
  if (sent) await session.postMessage({ type: "comparison", ...sent });
  await session.postMessage({
    type: "reply", text: result.reply,
    ...(report ? { report } : {}),
    ...(result.notice ? { notice: result.notice } : {}),
    ...(result.routed ? {
      routed: {
        providerName: providerName(session, result.routed.providerId), model: result.routed.model,
        ...(result.routed.level === undefined ? {} : { level: result.routed.level }),
      },
    } : {}),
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
        if (isAvailablePair(parsed, options)) {
          if (session.chatId !== undefined) await session.selections.remember(session.chatId, parsed);
          session.shown = { providerId: parsed.providerId, model: parsed.model };
        }
        await postSelection(session, options);
      });
      return;
    case "send": {
      session.pending = undefined;
      const provider = await resolvePair(session, parsed);
      if (!provider) return;
      await send(session, parsed, provider, parsed.text, parsed.mode);
      return;
    }
    case "retry": {
      if (!session.pending) return;
      const provider = await resolvePair(session, parsed);
      if (provider) await send(session, parsed, provider, "", parsed.mode);
      return;
    }
    case "openProviders":
      // Si no se puede abrir la vista de proveedores, la conversación sigue igual: no hay nada que avisar en el chat.
      await Promise.resolve(session.openProviders()).catch(() => undefined);
      return;
    case "manageSubscription":
      await Promise.resolve(session.manageSubscription?.()).catch(() => undefined);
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
  runChatAction(action: SavedChatAction): Promise<void>;
}

/** Abre la webview. En el lateral, muestra el historial y guarda el chat nuevo al primer envío válido. */
export async function openConversation(options: ConversationDeps & {
  sidebarHistory?: Pick<SendOptions["history"], "listChats" | "getMessagesForDisplay">;
  startWithHistory?: boolean;
  manageChat?(action: ManageChatAction): Promise<boolean>;
  webview: {
    html: string;
    postMessage(message: unknown): PromiseLike<boolean>;
    onDidReceiveMessage(listener: (message: unknown) => unknown): { dispose(): unknown };
  };
}): Promise<OpenConversation> {
  const { webview, sidebarHistory, manageChat, startWithHistory = Boolean(sidebarHistory), ...deps } = options;
  const initialChatId = startWithHistory ? undefined : (await deps.history.createChat("Nuevo chat")).id;
  let closed = false;
  let session = createSession(initialChatId);
  let sending = false;
  let navigating = false;
  let markReady!: () => void;
  const ready = new Promise<void>((resolve) => { markReady = resolve; });

  function createSession(chatId?: string): ConversationSession {
    const next: ConversationSession = {
      ...deps, chatId,
      postMessage: (value) => !closed && next === session ? webview.postMessage(value) : Promise.resolve(false),
    };
    return next;
  }

  async function postHistory(): Promise<void> {
    if (!sidebarHistory) return;
    await session.postMessage({
      type: "chatHistory",
      chats: sidebarHistory.listChats().map(({ id, title, lastActivityAt }) => ({
        id, title, lastActivityAt: lastActivityAt.toISOString(),
      })),
      ...(manageChat ? { canManage: true } : {}),
    });
  }

  function refresh(): Promise<void> {
    const current = session;
    return updateList(current, async () => { await postSelection(current, await readOptionsForList(current)); });
  }

  async function navigate(chatId?: string): Promise<void> {
    if (!sidebarHistory || sending || navigating) return;
    navigating = true;
    try {
      if (chatId === undefined) {
        session = createSession();
        await postHistory();
      } else {
        if (!sidebarHistory.listChats().some(({ id }) => id === chatId)) return;
        const messages = await sidebarHistory.getMessagesForDisplay(chatId);
        if (closed) return;
        session = createSession(chatId);
        await session.postMessage({
          type: "chatRestored",
          messages: messages.map(({ role, content }) => ({ role, text: content })),
        });
      }
      await refresh();
    } finally { navigating = false; }
  }

  async function manage(action: ManageChatAction): Promise<void> {
    if (!manageChat || sending || navigating) return;
    navigating = true;
    try {
      if (!await manageChat(action) || closed) return;
      if (action.type === "deleteChat" && session.chatId === action.chatId) {
        session = createSession();
        await postHistory();
        await refresh();
      } else if (session.chatId === undefined) {
        await postHistory();
      }
    } finally { navigating = false; }
  }

  async function receive(message: unknown): Promise<void> {
    const parsed = parseSelectorMessage(message);
    if (!parsed || navigating || closed) return;
    const isSend = parsed.type === "send" || parsed.type === "retry";
    if (isSend && sending) return;
    if (isSend) sending = true;
    try {
      if (parsed.type === "openChat") await navigate(parsed.chatId);
      else if (parsed.type === "showChatHistory") await navigate();
      else if (parsed.type === "renameChat" || parsed.type === "deleteChat") await manage(parsed);
      else {
        if (parsed.type === "ready" && session.chatId === undefined) await postHistory();
        await handleConversationMessage(parsed, session);
      }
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
      if (parsed.type === "ready") markReady();
    }
  }

  const listener = webview.onDidReceiveMessage(receive);
  webview.html = conversationHtml(randomUUID(), Boolean(sidebarHistory) && !startWithHistory);
  return {
    dispose: () => { closed = true; markReady(); return listener.dispose(); },
    refresh,
    async runChatAction(action) {
      await ready;
      if (closed || sending || navigating) throw new Error("El chat está ocupado o no está disponible.");
      await receive(action);
    },
  };
}
