import { apiBillingNotices } from "../providers/apiBillingNotices";
import { renderMarkdown } from "./renderMarkdown";
import type { ProviderUsageNotice } from "./providerUsage";

const usageMessages: Record<ProviderUsageNotice, string> = {
  "near-limit": "Se acerca un límite de uso. Consulta los límites activos en el proveedor. Saldo no comunicado.",
  "rate-limited": "El proveedor aplicó un límite de ritmo o uso. Consulta sus límites antes de reintentar.",
  "spend-limit": "Se alcanzó un límite de gasto. Revisa la facturación de la cuenta o proyecto.",
  "insufficient-balance": "El proveedor indica que el saldo es insuficiente. Revisa la facturación de la cuenta.",
  "low-balance": "El proveedor indica un saldo bajo. Consulta el saldo y los límites activos en DeepSeek.",
  "billing-error": "El proveedor indica un problema de facturación. Revisa la cuenta o el proyecto.",
  "unknown-limit": "El proveedor restringió el envío. El saldo y la causa concreta del límite son desconocidos.",
  "unknown": "Saldo o límite restante desconocidos. Consulta el panel del proveedor.",
  "gemini-limit": "Gemini rechazó el envío por un límite de uso. El restante es desconocido. Consulta los límites en Google AI Studio.",
  "gemini-unknown": "Consulta en Google AI Studio los límites de peticiones por minuto y día y de tokens por minuto. Saldo y restante desconocidos.",
};

/** Página de la conversación (ADR-009): sin recursos externos y con el script y los estilos firmados con el nonce. */
export function conversationHtml(nonce: string): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<style nonce="${nonce}">
body{font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-sideBar-background);margin:0;padding:16px}
main{display:flex;flex-direction:column;min-height:calc(100vh - 32px);gap:16px}h1{font-size:1.1em}#messages{flex:1;overflow-wrap:anywhere;white-space:pre-wrap}.user{text-align:right}.status,.optimization-notice,.routing{color:var(--vscode-descriptionForeground)}.optimization-notice{font-style:italic}.error{color:var(--vscode-errorForeground)}
.conversation{display:flex;flex:1;min-width:0;flex-direction:column}#messages:empty{display:none}.empty-chat{margin:auto;padding:32px 12px;text-align:center;color:var(--vscode-descriptionForeground);line-height:1.5}.empty-chat[hidden]{display:none}.empty-chat svg{width:48px;height:48px;color:var(--vscode-textLink-foreground)}.empty-chat h2{color:var(--vscode-foreground);font-size:1.25em;margin:16px 0 8px}.empty-chat p{max-width:28em;margin:0 auto}.user{margin:16px 0 20px auto;padding:12px;border-radius:8px;max-width:90%;width:fit-content;text-align:left;background:var(--vscode-editor-inactiveSelectionBackground,var(--vscode-list-hoverBackground));border:1px solid var(--vscode-contrastBorder,transparent);overflow-wrap:anywhere}.assistant{line-height:1.5}.composer{border:1px solid var(--vscode-input-border,var(--vscode-panel-border));border-radius:8px;background:var(--vscode-input-background);padding:12px;min-width:0}.composer label[for=prompt]{display:block;margin-bottom:8px}.composer textarea{background:transparent;border:0;padding:4px 0;min-height:64px}.composer-row button{border-radius:4px}.error{border-inline-start:3px solid var(--vscode-errorForeground);padding:10px 12px;background:var(--vscode-inputValidation-errorBackground,transparent)}#retry{align-self:flex-start;border:1px solid var(--vscode-button-border,transparent);background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}
.assistant{min-width:0;white-space:normal}p.assistant,.assistant p{white-space:pre-wrap}.assistant pre{max-width:100%;overflow-x:auto;white-space:pre;background:var(--vscode-textCodeBlock-background);padding:8px;box-sizing:border-box}.assistant code{font-family:var(--vscode-editor-font-family)}.assistant a{color:var(--vscode-textLink-foreground)}.assistant a:focus-visible,.assistant pre:focus-visible{outline:1px solid var(--vscode-focusBorder)}
.user::before,.assistant::before{display:block;margin-bottom:6px;color:var(--vscode-descriptionForeground);font-size:.85em;font-weight:600;white-space:normal}.user::before{content:'Tú'}.assistant::before{content:'AURA'}.assistant{margin:20px 0 24px}.user{background:var(--vscode-textBlockQuote-background,var(--vscode-list-hoverBackground));border-color:var(--vscode-panel-border,var(--vscode-contrastBorder,transparent))}
.assistant blockquote{margin:12px 0;padding:0 12px;border-left:3px solid var(--vscode-textBlockQuote-border);background:var(--vscode-textBlockQuote-background)}.assistant hr{border:0;border-top:1px solid var(--vscode-panel-border, var(--vscode-contrastBorder));margin:16px 0}.assistant h1,.assistant h2,.assistant h3,.assistant h4,.assistant h5,.assistant h6{line-height:1.3;margin:16px 0 8px}
textarea{box-sizing:border-box;width:100%;min-height:80px;background:var(--vscode-input-background);color:var(--vscode-input-foreground);border:1px solid var(--vscode-input-border, transparent);font:inherit;padding:8px;resize:vertical}
select{font:inherit;background:var(--vscode-dropdown-background);color:var(--vscode-dropdown-foreground);border:1px solid var(--vscode-dropdown-border, transparent);padding:4px;max-width:100%}option:disabled{color:var(--vscode-disabledForeground)}
.composer-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-top:8px}.mode{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.hint,#notice{color:var(--vscode-descriptionForeground)}#notice:empty{display:none}
.composer-row{gap:8px}.composer-row label[for=provider],.composer-row label[for=model]{font-size:.9em;color:var(--vscode-descriptionForeground)}.composer-row select{min-width:0;flex:1 1 110px;border-radius:4px;padding:6px}.mode{width:100%;gap:12px}.mode label{display:inline-flex;align-items:center;gap:4px}.hint{flex-basis:100%}.composer-row button{margin-inline-start:auto}
.usage-notice{border-inline-start:2px solid var(--vscode-editorWarning-foreground);padding-inline-start:8px}
#api-billing p{margin:8px 0 0;overflow-wrap:anywhere}
button{font:inherit;background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:0;padding:8px 16px;cursor:pointer}button:focus-visible,textarea:focus-visible,select:focus-visible,input:focus-visible{outline:1px solid var(--vscode-focusBorder)}button:disabled,select:disabled{opacity:.6}
.alert{white-space:normal;border-left:2px solid var(--vscode-textLink-foreground);padding:4px 8px;margin:0 0 1em}.alert summary{cursor:pointer}.alert summary::before{content:"\\1F6E1" / "";margin-right:4px}.alert table{border-collapse:collapse;margin:8px 0}.alert th,.alert td{text-align:left;padding:2px 12px 2px 0}.alert th{font-weight:600}
.comparison{white-space:normal;border-left:2px solid var(--vscode-descriptionForeground);padding:4px 8px;margin:0 0 1em}.comparison summary{cursor:pointer}.comparison figure{margin:8px 0}.comparison figcaption{font-weight:600}.comparison pre{font-family:var(--vscode-editor-font-family);white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}.comparison p{color:var(--vscode-descriptionForeground)}
@media (max-width:360px){.alert thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.alert tr,.alert td{display:block}.alert tr{padding:4px 0}}
</style></head><body><main><h1>AURA CHAT</h1><div class="conversation"><div id="empty-chat" class="empty-chat"><svg viewBox="0 0 256 256" aria-hidden="true"><defs><path id="petal" d="M128 119 C116 102 98 72 98 49 C98 8 158 8 158 49 C158 72 140 102 128 119 Z"/></defs><g fill="currentColor"><use href="#petal"/><use href="#petal" transform="rotate(72 128 128)"/><use href="#petal" transform="rotate(144 128 128)"/><use href="#petal" transform="rotate(216 128 128)"/><use href="#petal" transform="rotate(288 128 128)"/></g></svg><h2>Nuevo chat</h2><p>Pregunta sobre tu código o pide ayuda con una tarea de desarrollo.</p></div><div id="messages" role="log" aria-live="polite"></div></div><div id="error" class="error" role="alert" hidden></div><button id="retry" type="button" hidden>Reintentar</button>
<form id="form" class="composer" aria-label="Enviar mensaje"><label for="prompt">Escribe un mensaje</label><textarea id="prompt" required></textarea>
<div class="composer-row"><div class="mode" role="radiogroup" aria-label="Modo"><label><input type="radio" name="mode" value="manual" checked> Manual</label><label><input type="radio" name="mode" value="auto" disabled aria-describedby="auto-reason"> Auto</label><span id="auto-reason" class="hint">Disponible próximamente</span></div>
<label for="provider">Proveedor</label><select id="provider" disabled><option value="" disabled selected>Cargando proveedores…</option></select><label for="model">Modelo</label><select id="model" disabled><option value="" disabled selected>Cargando modelos…</option></select>
<button id="send" type="submit" disabled>Enviar</button></div>
<div id="api-billing" role="status" aria-atomic="true"></div>
<div class="composer-row"><span id="notice" role="status"></span><button id="configure" type="button" hidden>Configurar proveedores</button></div></form></main>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const renderMarkdown = ${renderMarkdown.toString()};
const usageText = new Map(${JSON.stringify(Object.entries(usageMessages))});
const byId = (id) => document.getElementById(id);
const messages = byId('messages');
const emptyChat = byId('empty-chat');
const error = byId('error');
const retry = byId('retry');
const prompt = byId('prompt');
const provider = byId('provider');
const model = byId('model');
const send = byId('send');
const notice = byId('notice');
const billing = byId('api-billing');
const billingNotes = new Map(${JSON.stringify([...apiBillingNotices])});
const configure = byId('configure');
const autoReason = byId('auto-reason');
const autoMode = document.querySelector('input[name="mode"][value="auto"]');
const manualMode = document.querySelector('input[name="mode"][value="manual"]');
let autoUnavailableReason = autoReason.textContent;
let pairs = [];
let selected;
let busy = false;
let sentText = '';
let retrying = false;
let status;
let comparison;
const keyOf = (pair) => JSON.stringify([pair.providerId, pair.model]);
const isAvailable = (pair) => pairs.some((item) => item.available && keyOf(item) === keyOf(pair));
function add(text, className) { const item = document.createElement('p'); item.className = className; item.textContent = text; if (className === 'user') { item.setAttribute('role', 'group'); item.setAttribute('aria-label', 'Tu mensaje'); } messages.appendChild(item); return item; }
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
function block(label, text) { const figure = element('figure'); figure.append(element('figcaption', label), element('pre', text)); return figure; }
function addComparison(data) {
  const details = element('details'); details.className = 'comparison';
  const optimized = typeof data.optimized === 'string';
  details.append(element('summary', optimized ? 'AURA optimizó el prompt antes de enviarlo' : 'El prompt se envió sin optimizar'));
  if (optimized) details.append(block('Original', data.original), block('Optimizado (enviado)', data.optimized));
  else details.append(block('Prompt enviado', data.original));
  details.append(element('p', 'Los datos sensibles se muestran como marcadores.'));
  messages.appendChild(details);
}
function clearStatus() { if (status) status.remove(); status = undefined; }
function canSend() { return !busy && selected !== undefined && isAvailable(selected); }
function isAuto() { return autoMode.checked && !autoMode.disabled; }
function refresh() { provider.disabled = busy || pairs.length === 0 || isAuto(); model.disabled = busy || !provider.value || isAuto(); send.disabled = !canSend(); }
function updateMode() {
  if (autoMode.disabled) autoReason.textContent = autoUnavailableReason;
  else autoReason.textContent = isAuto() ? 'Lo elige AURA. Si no decide, usa el modelo elegido.' : '';
}
function updateBilling() {
  const providerIds = !selected ? [] : isAuto()
    ? pairs.filter((pair) => pair.available).map((pair) => pair.providerId)
    : [selected.providerId];
  const notes = [...new Set(providerIds)].map((id) => billingNotes.get(id)).filter(Boolean);
  billing.replaceChildren(...notes.map((text) => element('p', text)));
}
function withMode(message) { return isAuto() ? Object.assign(message, { mode: 'auto' }) : message; }
function routingText(routed) {
  const target = 'Enviado a ' + routed.providerName + ' · ' + routed.model;
  return target + (typeof routed.level === 'number' ? ' (decidió el nivel ' + routed.level + ').' : ' (ningún nivel decidió; se usó el modelo elegido).');
}
function showNotice(text, withConfigure) { notice.textContent = text; configure.hidden = !withConfigure; }
function updateNotice() {
  const unavailable = pairs.filter((pair) => !pair.available);
  const reason = unavailable.length > 0
    ? [...new Set(unavailable.map((pair) => pair.providerName))].join(', ') + ': clave inválida, revísala en Proveedores.'
    : '';
  if (pairs.length === 0) showNotice('Todavía no has configurado ningún proveedor de IA.', true);
  else if (unavailable.length === pairs.length) showNotice('Ninguno de tus proveedores está disponible. Revisa sus claves en Proveedores.', true);
  else if (!selected) showNotice(['El modelo que tenías elegido ya no está disponible. Elige otro.', reason].filter(Boolean).join(' '), reason !== '');
  else showNotice(reason, reason !== '');
}
function option(text, value, disabled) { const item = document.createElement('option'); item.textContent = text; item.value = value; item.disabled = disabled; return item; }
function renderModels() {
  const matching = pairs.filter((pair) => pair.providerId === provider.value);
  const placeholder = option('Elige un modelo', '', true);
  if (!matching.length) {
    model.replaceChildren(placeholder);
  } else {
    const group = element('optgroup');
    group.label = matching[0].providerName;
    for (const pair of matching) {
      group.append(option(pair.available ? pair.model : pair.model + ' — ' + pair.reason, keyOf(pair), !pair.available));
    }
    model.replaceChildren(placeholder, group);
  }
  model.value = selected ? keyOf(selected) : '';
  updateModelTitle();
}
function updateModelTitle() {
  model.title = model.selectedOptions[0]?.textContent ?? '';
}
function render(data) {
  pairs = Array.isArray(data.pairs) ? data.pairs : [];
  selected = data.selected && isAvailable(data.selected) ? data.selected : undefined;
  if (data.auto && typeof data.auto.reason === 'string') autoUnavailableReason = data.auto.reason;
  autoMode.disabled = !(data.auto && data.auto.enabled === true);
  if (autoMode.disabled && autoMode.checked) manualMode.checked = true;
  updateMode();
  const providerOptions = new Map();
  for (const pair of pairs) {
    if (!providerOptions.has(pair.providerId)) providerOptions.set(pair.providerId, option(pair.providerName, pair.providerId, true));
    if (pair.available) providerOptions.get(pair.providerId).disabled = false;
  }
  const previousProvider = provider.value;
  provider.replaceChildren(option('Elige un proveedor', '', true), ...providerOptions.values());
  const defaultProvider = providerOptions.size === 1 ? providerOptions.keys().next().value : '';
  provider.value = selected?.providerId ?? (providerOptions.has(previousProvider) ? previousProvider : defaultProvider);
  renderModels();
  updateNotice();
  updateBilling();
  refresh();
}
function start() { busy = true; error.hidden = true; retry.hidden = true; refresh(); }
function submit() {
  const text = prompt.value;
  if (!text.trim() || !canSend()) return;
  sentText = text;
  retrying = false;
  start();
  vscode.postMessage(withMode({ type: 'send', text, providerId: selected.providerId, model: selected.model }));
}
function finish() { clearStatus(); busy = false; refresh(); }
byId('form').addEventListener('submit', (event) => { event.preventDefault(); submit(); });
prompt.addEventListener('keydown', (event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); submit(); } });
provider.addEventListener('change', () => {
  const pair = pairs.find((item) => item.providerId === provider.value && item.available);
  if (!pair) return;
  selected = { providerId: pair.providerId, model: pair.model };
  renderModels(); updateNotice(); updateBilling(); refresh();
  vscode.postMessage({ type: 'select', providerId: selected.providerId, model: selected.model });
});
model.addEventListener('change', () => {
  const pair = pairs.find((item) => item.providerId === provider.value && keyOf(item) === model.value);
  if (!pair || !pair.available) return;
  selected = { providerId: pair.providerId, model: pair.model };
  updateModelTitle();
  updateNotice();
  updateBilling();
  refresh();
  vscode.postMessage({ type: 'select', providerId: pair.providerId, model: pair.model });
});
for (const radio of [autoMode, manualMode]) radio.addEventListener('change', () => { updateMode(); updateBilling(); refresh(); });
configure.addEventListener('click', () => vscode.postMessage({ type: 'openProviders' }));
retry.addEventListener('click', () => {
  if (!canSend()) return;
  retrying = true;
  start();
  status = add('Enviando…', 'status');
  vscode.postMessage(withMode({ type: 'retry', providerId: selected.providerId, model: selected.model }));
});
window.addEventListener('message', (event) => {
  const data = event.data;
  if (typeof data !== 'object' || data === null) return;
  if (data.type === 'selection') render(data);
  else if (data.type === 'accepted') {
    emptyChat.hidden = true;
    add(typeof data.text === 'string' ? data.text : sentText, 'user');
    if (prompt.value === sentText) prompt.value = '';
    sentText = '';
    status = add('Enviando…', 'status');
  }
  else if (data.type === 'comparison') comparison = typeof data.original === 'string' ? data : undefined;
  else if (data.type === 'providerUsage') {
    const text = usageText.get(data.notice);
    if (text && typeof data.providerName === 'string' && typeof data.model === 'string') {
      add(data.providerName + ' · ' + data.model + ' — ' + text, 'usage-notice');
    }
  }
  else if (data.type === 'unavailable') { finish(); showNotice(data.message, false); retry.hidden = !retrying; }
  else if (data.type === 'reply') {
    emptyChat.hidden = true;
    finish();
    if (data.report?.detections?.length > 0) addAlert(data.report);
    if (comparison) addComparison(comparison);
    comparison = undefined;
    if (typeof data.notice === 'string') add(data.notice, 'optimization-notice');
    if (data.routed && typeof data.routed.providerName === 'string' && typeof data.routed.model === 'string') add(routingText(data.routed), 'routing');
    const response = renderMarkdown(data.text); response.setAttribute('role', 'group'); response.setAttribute('aria-label', 'Respuesta de AURA'); messages.appendChild(response);
  }
  else if (data.type === 'error') { finish(); error.textContent = data.message; error.hidden = false; retry.hidden = data.canRetry === false; }
});
vscode.postMessage({ type: 'ready' });
</script></body></html>`;
}
