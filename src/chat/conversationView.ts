import { randomUUID } from "node:crypto";
import type { ProviderView } from "../providers/providersService";
import { listPairOptions, type PairOption } from "./availablePairs";
import type { ChatSelections } from "./chatSelections";
import { sendConversation } from "./conversation";
import type { ModelPair } from "./pairChooser";
import { parseSelectorMessage } from "./selectorMessages";

type SendOptions = Parameters<typeof sendConversation>[0];
type PreparedPrompt = NonNullable<SendOptions["preparedPrompt"]>;

/** Lo que necesita la conversación con selector, sin claves: solo las lee `credentials` al enviar. */
export interface ConversationDeps {
  history: SendOptions["history"];
  credentials: SendOptions["credentials"];
  providers: { listProviders(): Promise<readonly ProviderView[]> };
  chatEndpoints: Readonly<Record<string, string>>;
  selections: Pick<ChatSelections, "get" | "remember" | "initialPair">;
  openProviders(): unknown;
}

/** Estado de una conversación abierta. `pending` es el prompt ya guardado del último envío fallido. */
export interface ConversationSession extends ConversationDeps {
  chatId: string;
  postMessage(message: unknown): PromiseLike<boolean>;
  pending?: PreparedPrompt | undefined;
}

const auto = { enabled: false, reason: "Disponible próximamente" };

function samePair(left: ModelPair, right: ModelPair): boolean {
  return left.providerId === right.providerId && left.model === right.model;
}

async function readOptions(session: ConversationSession): Promise<PairOption[]> {
  return listPairOptions(await session.providers.listProviders(), session.chatEndpoints);
}

function isAvailable(pair: ModelPair, options: readonly PairOption[]): boolean {
  return options.some((option) => option.available && samePair(option, pair));
}

async function postSelection(session: ConversationSession, options: PairOption[], keepSelection = true): Promise<void> {
  const remembered = session.selections.get(session.chatId);
  const selected = !keepSelection || (remembered && !isAvailable(remembered, options))
    ? undefined
    : session.selections.initialPair(session.chatId, options);
  await session.postMessage({ type: "selection", pairs: options, ...(selected ? { selected } : {}), auto });
}

/** Comprueba la pareja justo antes de enviar. Si no está disponible, vacía la selección, avisa (M-02) y devuelve `undefined`. */
async function resolvePair(session: ConversationSession, pair: ModelPair): Promise<SendOptions["provider"] | undefined> {
  const options = await readOptions(session);
  const address = session.chatEndpoints[pair.providerId];
  if (!isAvailable(pair, options) || address === undefined) {
    const name = options.find((option) => option.providerId === pair.providerId)?.providerName ?? pair.providerId;
    await postSelection(session, options, false);
    await session.postMessage({
      type: "unavailable",
      message: `${name} · ${pair.model} ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.`,
    });
    return undefined;
  }
  await session.selections.remember(session.chatId, pair);
  return { id: pair.providerId, chatCompletionsUrl: address };
}

async function send(session: ConversationSession, pair: ModelPair, provider: SendOptions["provider"], text: string): Promise<void> {
  const result = await sendConversation({
    history: session.history, credentials: session.credentials, chatId: session.chatId,
    text, model: pair.model, provider,
    ...(session.pending ? { preparedPrompt: session.pending } : {}),
    onPrepared: (prompt) => { session.pending = prompt; },
  });
  if (!result.ok) {
    await session.postMessage({ type: "error", message: result.message });
    return;
  }
  session.pending = undefined;
  await session.postMessage({ type: "reply", text: result.reply });
}

/** Atiende un mensaje de la webview de la conversación (diseño de HU07-T01). */
export async function handleConversationMessage(message: unknown, session: ConversationSession): Promise<void> {
  const parsed = parseSelectorMessage(message);
  if (!parsed) return;
  switch (parsed.type) {
    case "ready":
      await postSelection(session, await readOptions(session));
      return;
    case "select": {
      const options = await readOptions(session);
      if (isAvailable(parsed, options)) await session.selections.remember(session.chatId, parsed);
      await postSelection(session, options);
      return;
    }
    case "send": {
      session.pending = undefined;
      const provider = await resolvePair(session, parsed);
      if (!provider) return;
      await session.postMessage({ type: "accepted" });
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
      session.openProviders();
  }
}

export function registerConversationView(
  host: { registerCommand(command: string, callback: () => unknown): { dispose(): unknown } },
  deps: { open(): unknown },
): { dispose(): unknown } {
  return host.registerCommand("aura.chat.open", () => deps.open());
}

/** Abre un chat nuevo en la webview, con el selector de modo, proveedor y modelo. */
export async function openConversation(options: ConversationDeps & {
  webview: {
    html: string;
    postMessage(message: unknown): PromiseLike<boolean>;
    onDidReceiveMessage(listener: (message: unknown) => unknown): { dispose(): unknown };
  };
}): Promise<{ dispose(): unknown }> {
  const { webview, ...deps } = options;
  const chat = await deps.history.createChat("Nuevo chat");
  webview.html = conversationHtml(randomUUID());
  const session: ConversationSession = { ...deps, chatId: chat.id, postMessage: (value) => webview.postMessage(value) };
  let sending = false;
  return webview.onDidReceiveMessage(async (message) => {
    const delivers = parseSelectorMessage(message)?.type;
    const isSend = delivers === "send" || delivers === "retry";
    if (isSend && sending) return;
    if (isSend) sending = true;
    try {
      await handleConversationMessage(message, session);
    } catch {
      session.pending = undefined;
      await webview.postMessage({ type: "error", message: "No se pudo completar la petición.", canRetry: false });
    } finally {
      if (isSend) sending = false;
    }
  });
}

function conversationHtml(nonce: string): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<style nonce="${nonce}">
body{font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-sideBar-background);margin:0;padding:16px}
main{display:flex;flex-direction:column;min-height:calc(100vh - 32px);gap:16px}h1{font-size:1.1em}#messages{flex:1;overflow-wrap:anywhere;white-space:pre-wrap}.user{text-align:right}.error{color:var(--vscode-errorForeground)}
textarea{box-sizing:border-box;width:100%;min-height:80px;background:var(--vscode-input-background);color:var(--vscode-input-foreground);border:1px solid var(--vscode-input-border, transparent);font:inherit;padding:8px;resize:vertical}
button{font:inherit;background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:0;padding:8px 16px;cursor:pointer}button:focus-visible,textarea:focus-visible{outline:1px solid var(--vscode-focusBorder)}button:disabled{opacity:.6}
</style></head><body><main><h1>AURA CHAT</h1><div id="messages" role="log" aria-live="polite"></div><div id="error" class="error" role="alert" hidden></div><button id="retry" type="button" hidden>Reintentar</button><form id="form"><label for="prompt">Escribe un mensaje</label><textarea id="prompt" required></textarea><button id="send" type="submit">Enviar</button></form></main>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const messages = document.getElementById('messages');
const error = document.getElementById('error');
const retry = document.getElementById('retry');
const prompt = document.getElementById('prompt');
const send = document.getElementById('send');
function add(text, className) { const item = document.createElement('p'); item.className = className; item.textContent = text; messages.appendChild(item); }
function busy() { error.hidden = true; retry.hidden = true; send.disabled = true; }
document.getElementById('form').addEventListener('submit', event => { event.preventDefault(); const text = prompt.value; if (!text.trim()) return; prompt.value = ''; add(text, 'user'); busy(); vscode.postMessage({ type: 'send', text }); });
retry.addEventListener('click', () => { busy(); vscode.postMessage({ type: 'retry' }); });
window.addEventListener('message', event => { const data = event.data; if (data.type === 'error') { error.textContent = data.message; error.hidden = false; retry.hidden = data.canRetry === false; send.disabled = false; } else if (data.type === 'reply') { add(data.text, 'assistant'); send.disabled = false; } });
</script></body></html>`;
}
