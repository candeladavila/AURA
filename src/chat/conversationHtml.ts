/** Página de la conversación (ADR-009): sin recursos externos y con el script y los estilos firmados con el nonce. */
export function conversationHtml(nonce: string): string {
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
