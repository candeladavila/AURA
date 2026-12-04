import { randomUUID } from "node:crypto";
import { sendConversation } from "./conversation";
import type { DetectionReport } from "./detectionReport";

type Options = Omit<Parameters<typeof sendConversation>[0], "text"> & {
  postMessage(message: unknown): PromiseLike<boolean>;
};

export async function handleConversationMessage(message: unknown, options: Options): Promise<"success" | "error" | undefined> {
  if (typeof message !== "object" || message === null || !("type" in message)) return;
  const isRetry = message.type === "retry" && options.preparedPrompt !== undefined;
  const text = "text" in message && typeof message.text === "string" ? message.text : "";
  if (!isRetry && (message.type !== "send" || !text.trim())) return;

  let report: DetectionReport | undefined;
  const result = await sendConversation({ ...options, text, onReport: (value) => { report = value; } });
  if (!result.ok) {
    await options.postMessage({ type: "error", message: result.message });
    return "error";
  }
  await options.postMessage({ type: "reply", text: result.reply, ...(report ? { report } : {}) });
  return "success";
}

export function registerConversationView(
  host: { registerCommand(command: string, callback: () => unknown): { dispose(): unknown } },
  deps: { open(): unknown },
): { dispose(): unknown } {
  return host.registerCommand("aura.chat.open", () => deps.open());
}

export async function openConversation(options: Omit<Options, "chatId" | "postMessage"> & {
  webview: {
    html: string;
    postMessage(message: unknown): PromiseLike<boolean>;
    onDidReceiveMessage(listener: (message: unknown) => unknown): { dispose(): unknown };
  };
}): Promise<{ dispose(): unknown }> {
  const chat = await options.history.createChat("Nuevo chat");
  const nonce = randomUUID();
  options.webview.html = conversationHtml(nonce);
  let sending = false;
  let pending: Options["preparedPrompt"];
  return options.webview.onDidReceiveMessage(async (message) => {
    if (sending) return;
    sending = true;
    try {
      const retrying = typeof message === "object" && message !== null && "type" in message && message.type === "retry";
      if (!retrying) pending = undefined;
      const result = await handleConversationMessage(message, {
        ...options, chatId: chat.id, postMessage: (value) => options.webview.postMessage(value),
        ...(pending ? { preparedPrompt: pending } : {}), onPrepared: (prompt) => { pending = prompt; },
      });
      if (result === "success") pending = undefined;
    } catch {
      pending = undefined;
      await options.webview.postMessage({ type: "error", message: "No se pudo completar la petición.", canRetry: false });
    } finally {
      sending = false;
    }
  });
}

type ConfiguredProvider = { id: string; name: string; models: string[] };
type Selection = { label: string; providerId: string; model: string };
type ConversationWebview = Parameters<typeof openConversation>[0]["webview"];

export async function openConfiguredConversation(options: {
  history: Options["history"];
  credentials: Options["credentials"];
  providers: ConfiguredProvider[];
  select(items: Selection[]): PromiseLike<Selection | undefined>;
  createWebview(): ConversationWebview;
  showError(message: string): unknown;
  endpoints?: Readonly<Record<string, string>>;
}): Promise<{ dispose(): unknown } | undefined> {
  const endpoints = options.endpoints ?? { openai: "https://api.openai.com/v1/chat/completions" };
  const items = options.providers.flatMap((provider) =>
    endpoints[provider.id] ? provider.models.map((model) => ({ label: `${provider.name} · ${model}`, providerId: provider.id, model })) : [],
  );
  if (items.length === 0) {
    options.showError("Configura un proveedor compatible antes de iniciar un chat.");
    return;
  }
  const selected = await options.select(items);
  if (!selected) return;
  const address = endpoints[selected.providerId];
  if (!address || !items.some((item) => item.providerId === selected.providerId && item.model === selected.model)) return;
  return openConversation({
    history: options.history, credentials: options.credentials, model: selected.model,
    provider: { id: selected.providerId, chatCompletionsUrl: address }, webview: options.createWebview(),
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
.alert{white-space:normal;border-left:2px solid var(--vscode-textLink-foreground);padding:4px 8px;margin:0 0 1em}.alert summary{cursor:pointer}.alert summary::before{content:"\\1F6E1" / "";margin-right:4px}.alert table{border-collapse:collapse;margin:8px 0}.alert th,.alert td{text-align:left;padding:2px 12px 2px 0}.alert th{font-weight:600}
@media (max-width:360px){.alert thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.alert tr,.alert td{display:block}.alert tr{padding:4px 0}}
</style></head><body><main><h1>AURA CHAT</h1><div id="messages" role="log" aria-live="polite"></div><div id="error" class="error" role="alert" hidden></div><button id="retry" type="button" hidden>Reintentar</button><form id="form"><label for="prompt">Escribe un mensaje</label><textarea id="prompt" required></textarea><button id="send" type="submit">Enviar</button></form></main>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const messages = document.getElementById('messages');
const error = document.getElementById('error');
const retry = document.getElementById('retry');
const prompt = document.getElementById('prompt');
const send = document.getElementById('send');
function add(text, className) { const item = document.createElement('p'); item.className = className; item.textContent = text; messages.appendChild(item); }
function element(tag, text) { const item = document.createElement(tag); if (text !== undefined) item.textContent = text; return item; }
function addAlert(report) {
  const alert = element('details'); alert.className = 'alert';
  const summary = element('summary', report.detections.length === 1 ? 'AURA ocultó 1 dato sensible antes de enviar' : 'AURA ocultó ' + report.detections.length + ' datos sensibles antes de enviar');
  const table = element('table'); const head = element('tr'); head.append(element('th', 'Tipo'), element('th', 'Ubicación'), element('th', 'Marcador'));
  const thead = element('thead'); const tbody = element('tbody'); thead.append(head); table.append(thead, tbody);
  for (const detection of report.detections) {
    const row = element('tr'); const marker = element('td', '[SECRET_' + detection.marker.slice(detection.marker.lastIndexOf('_') + 1, -1) + ']'); marker.title = detection.marker;
    row.append(element('td', detection.typeLabel), element('td', 'Línea ' + detection.location.line + ', columna ' + detection.location.column), marker);
    tbody.append(row);
  }
  const until = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(report.recoverableUntil));
  alert.append(summary, table, element('p', 'Podrás ver los valores originales en este chat hasta el ' + until + '.'));
  messages.appendChild(alert);
}
function busy() { error.hidden = true; retry.hidden = true; send.disabled = true; }
document.getElementById('form').addEventListener('submit', event => { event.preventDefault(); const text = prompt.value; if (!text.trim()) return; prompt.value = ''; add(text, 'user'); busy(); vscode.postMessage({ type: 'send', text }); });
retry.addEventListener('click', () => { busy(); vscode.postMessage({ type: 'retry' }); });
window.addEventListener('message', event => { const data = event.data; if (data.type === 'error') { error.textContent = data.message; error.hidden = false; retry.hidden = data.canRetry === false; send.disabled = false; } else if (data.type === 'reply') { if (data.report?.detections?.length > 0) addAlert(data.report); add(data.text, 'assistant'); send.disabled = false; } });
</script></body></html>`;
}
