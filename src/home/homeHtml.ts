import { randomUUID } from "node:crypto";
import { chatMenuHtml, chatMenuScript, chatMenuStyles } from "../chat/chatContextMenu";
import type { Chat } from "../persistence/chatStore";
import type { SpendProvider } from "../providers/monthlySpend";
import { billingSnapshot, monthlySpendHtml, monthlySpendScript, monthlySpendStyle, type BillingPanelState } from "./monthlySpendHtml";
import type { SubscriptionProvider, SubscriptionUsage } from "../providers/subscriptionUsage";
import { subscriptionSnapshot, subscriptionUsageHtml, subscriptionUsageScript } from "./subscriptionUsageHtml";

export type Summary = { id?: string; name: string; status: "valid" | "invalid" | "unchecked" | "missing" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

type ListedChat = Pick<Chat, "title" | "lastActivityAt"> & Partial<Pick<Chat, "id">>;

function chatRows(chats: readonly ListedChat[]): string {
  return chats.map((chat) => {
    const id = chat.id === undefined ? undefined : escapeHtml(chat.id);
    const title = escapeHtml(chat.title);
    const date = escapeHtml(chat.lastActivityAt.toLocaleDateString("es-ES"));
    const details = `<span><span class="chat-title">${title}</span><small>${date}</small></span>`;
    const icon = '<svg class="chat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 4h16v12H9l-5 4z"/></svg>';
    if (id === undefined) return `<li>${icon}${details}</li>`;
    return `<li class="chat-row"><button class="chat-open saved-chat-row" data-chat-action="openChat" data-chat-id="${id}" data-chat-menu aria-haspopup="menu" aria-expanded="false">${icon}${details}</button></li>`;
  }).join("");
}

/** El HTML solo recibe nombres, estados y títulos enmascarados, nunca claves ni mensajes. */
export function renderHome(providers: readonly Summary[], chats: readonly ListedChat[] = [], nonce = randomUUID(), signedIn = false, activePage: "home" | "providers" | "account" | "history" = "home", loadError = false, billing: ReadonlyMap<SpendProvider, BillingPanelState> = new Map(), subscriptions: ReadonlyMap<SubscriptionProvider, SubscriptionUsage> = new Map()): string {
  const labels = { valid: "Conectado", invalid: "Error de conexión", unchecked: "Sin comprobar", missing: "Sin clave" };
  const rows = providers.map((p) => `<li><span>${escapeHtml(p.name)}</span><span class="status ${p.status}"><span aria-hidden="true">●</span> ${labels[p.status]}</span></li>`).join("");
  const management = providers.map((p) => `<li><div class="provider-header"><span>${escapeHtml(p.name)}</span><span class="status ${p.status}"><span aria-hidden="true">●</span> ${labels[p.status]}</span></div>${monthlySpendHtml(p.id)}<div class="provider-actions"><button data-command="aura.providers.testConnection" data-provider="${escapeHtml(p.id ?? "")}">Comprobar conexión</button><button data-command="aura.providers.edit" data-provider="${escapeHtml(p.id ?? "")}">Editar</button><button data-command="aura.providers.delete" data-provider="${escapeHtml(p.id ?? "")}">Eliminar</button></div></li>`).join("");
  const recent = chatRows(chats.slice(0, 5));
  const savedChats = chatRows(chats);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'"><style nonce="${nonce}">
  *{box-sizing:border-box} body{margin:0;color:var(--vscode-foreground);background:var(--vscode-sideBar-background);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)} button{font:inherit;color:inherit;cursor:pointer} button:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px} .nav{display:flex;gap:24px;padding:0 16px;border-bottom:1px solid var(--vscode-panel-border);overflow-x:auto}.nav button{white-space:nowrap;background:none;border:0;padding:16px 0;color:var(--vscode-descriptionForeground)} .nav .selected{color:var(--vscode-textLink-foreground);border-bottom:2px solid var(--vscode-textLink-foreground);font-weight:600}.nav button:disabled{opacity:.6;cursor:default}main{padding:24px 16px 32px}.brand{display:flex;align-items:center;gap:14px;margin:0 0 34px;font-size:24px;font-weight:700;letter-spacing:.03em}.logo{width:26px;height:26px;color:var(--vscode-textLink-foreground)}.shield{margin-left:auto;color:var(--vscode-textLink-foreground)} section{margin-bottom:28px}.heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}h2{font-size:1em;margin:0;font-weight:600}.icon-button{border:0;background:none;color:var(--vscode-textLink-foreground);font-size:24px;line-height:1;padding:2px 6px}.providers{border:1px solid var(--vscode-panel-border);border-radius:5px;list-style:none;padding:0;margin:0;overflow:hidden}.providers li{display:flex;gap:12px;justify-content:space-between;align-items:center;padding:15px 12px;border-bottom:1px solid var(--vscode-panel-border);min-width:0}.providers li:last-child{border-bottom:0}.providers li>span:first-child{min-width:0;overflow-wrap:anywhere;font-weight:600}.status{text-align:right;font-size:.9em;color:var(--vscode-descriptionForeground)}.status.valid{color:var(--vscode-testing-iconPassed)}.status.invalid{color:var(--vscode-errorForeground)}.status.unchecked,.status.missing{color:var(--vscode-editorWarning-foreground)}.recent{list-style:none;margin:0;padding:0}.recent li{display:flex;gap:12px;padding:14px 4px;border-bottom:1px solid var(--vscode-panel-border);overflow-wrap:anywhere}.chat-icon{width:20px;height:20px;flex:none;color:var(--vscode-descriptionForeground)}.chat-title{display:block}small{display:block;color:var(--vscode-descriptionForeground);margin-top:5px}.empty{color:var(--vscode-descriptionForeground);line-height:1.5}.link{border:0;background:none;color:var(--vscode-textLink-foreground);padding:4px 0;text-align:left}.account{display:flex;flex-wrap:wrap;gap:8px 16px}.account button{border:0;background:none;color:var(--vscode-textLink-foreground);padding:4px 0}@media(max-width:300px){.nav{gap:14px}.providers li{align-items:flex-start;flex-wrap:wrap}.status{text-align:left}}
  .page[hidden]{display:none}.provider-actions{display:flex;flex-wrap:wrap;gap:8px}.provider-actions button{background:none;border:0;color:var(--vscode-textLink-foreground);padding:4px}.management li{display:block}.provider-header{display:flex;justify-content:space-between;align-items:center;gap:12px;font-weight:600}.usage{margin-top:14px;color:var(--vscode-descriptionForeground);font-size:.9em}.usage-track{height:6px;border-radius:4px;background:var(--vscode-progressBar-background);opacity:.2;margin-top:8px}.provider-actions{margin-top:12px}.provider-actions button{border:1px solid var(--vscode-button-border,var(--vscode-panel-border));border-radius:3px;padding:7px 10px}.nav button{cursor:pointer}
  .recent .chat-row{display:block;padding:4px 0}
  .chat-open{display:flex;width:100%;gap:12px;padding:10px 4px;align-items:flex-start;text-align:start}
  .chat-open{background:transparent;border:0;overflow-wrap:anywhere}
  ${chatMenuStyles}
  ${monthlySpendStyle}
  .subscription-card h3{margin:0;font:inherit;font-weight:600}
  </style></head><body><nav class="nav" aria-label="Navegación de AURA">${([['home','Inicio'],['providers','Proveedores'],['history','Historial'],['account','Cuenta']] as const).map(([id,label]) => `<button data-page="${id}"${activePage === id ? ' class="selected" aria-current="page"' : ''}>${label}</button>`).join('')}</nav><main><div class="page" data-screen="home"${activePage === "home" ? "" : " hidden"}><div class="brand"><svg class="logo" viewBox="0 0 256 256" aria-hidden="true"><defs><path id="p" d="M128 119 C116 102 98 72 98 49 C98 8 158 8 158 49 C158 72 140 102 128 119 Z"/></defs><g fill="currentColor"><use href="#p"/><use href="#p" transform="rotate(72 128 128)"/><use href="#p" transform="rotate(144 128 128)"/><use href="#p" transform="rotate(216 128 128)"/><use href="#p" transform="rotate(288 128 128)"/></g></svg><span>AURA</span><svg class="shield" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" role="img" aria-label="El enmascaramiento se realiza en local"><title>El enmascaramiento se realiza en local</title><path d="M12 2 3.5 5.5v5.7c0 5 3.4 8.6 8.5 10.8 5.1-2.2 8.5-5.8 8.5-10.8V5.5z"/><path d="m8 12 2.7 2.7L16.5 9"/></svg></div><section><div class="heading"><h2>Proveedores</h2><button class="icon-button" data-command="aura.providers.add" aria-label="Añadir proveedor">+</button></div>${rows ? `<ul class="providers">${rows}</ul>` : (loadError ? '' : '<p class="empty">Todavía no has configurado ningún proveedor.</p><button class="link" data-command="aura.providers.add">Añadir proveedor</button>')}</section><section><div class="heading"><h2>Conversaciones recientes</h2><button class="icon-button" data-command="aura.chat.open" aria-label="Abrir chat">+</button></div>${recent ? `<ul class="recent">${recent}</ul><button type="button" class="link" data-show-history aria-controls="conversation-history">Mostrar más</button>` : '<p class="empty">Aún no hay conversaciones. Abre el chat para empezar.</p>'}</section></div><section class="page" data-screen="account"${activePage === "account" ? "" : " hidden"}><div class="heading"><h2>Cuenta</h2></div><p>${signedIn ? "Sesión iniciada" : "Sin iniciar sesión"}</p><div class="account">${signedIn ? '<button data-command="aura.incidents.open">Ver incidencias de secretos</button><button data-command="aura.account.edit">Modificar cuenta</button><button data-command="aura.account.delete">Eliminar cuenta</button><button data-command="aura.account.logout">Cerrar sesión</button>' : '<button data-command="aura.account.login">Iniciar sesión</button><button data-command="aura.account.create">Crear cuenta</button>'}</div></section><section class="page" data-screen="providers"${activePage === "providers" ? "" : " hidden"}><div class="heading"><h2>Proveedores de IA</h2><button class="icon-button" data-command="aura.providers.add" aria-label="Añadir proveedor">+</button></div>${management ? `<ul class="providers management">${management}</ul>` : (loadError ? '' : '<p class="empty">Todavía no has configurado ningún proveedor.</p><button class="link" data-command="aura.providers.add">Añadir proveedor</button>')}${subscriptionUsageHtml}</section><section id="conversation-history" class="page" data-screen="history"${activePage === "history" ? "" : " hidden"}><div class="heading"><h2>Conversaciones</h2></div>${savedChats ? `<ul class="recent">${savedChats}</ul>` : '<p class="empty">Aún no hay conversaciones.</p>'}<button class="link" data-command="aura.history.focus">Historial de peticiones</button></section>${loadError ? '<div role="alert"><p>No se pudieron cargar los proveedores.</p><button class="link" data-command="aura.home.retry">Reintentar</button></div>' : ''}</main>
${chatMenuHtml}
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const initialBilling = ${billingSnapshot(billing)};
const initialSubscriptions = ${subscriptionSnapshot(subscriptions)};
${subscriptionUsageScript}
${monthlySpendScript}
${chatMenuScript}
const closeChatMenu = bindChatMenu((chatAction, chatId) => vscode.postMessage({ chatAction, chatId }));
const tabs = [...document.querySelectorAll('button[data-page]')];
const screens = [...document.querySelectorAll('[data-screen]')];

function focusKey(button) {
  return [button.closest('[data-screen]')?.dataset.screen, button.dataset.page,
    button.dataset.command, button.dataset.provider, button.dataset.chatId,
    button.dataset.billingAction, button.closest('[data-billing-provider]')?.dataset.billingProvider].join('|');
}
const saved = vscode.getState?.();
if (saved?.focusKey) {
  [...document.querySelectorAll('button')].find(
    (button) => !button.closest('[hidden]') && focusKey(button) === saved.focusKey,
  )?.focus();
}
document.addEventListener('focusin', (event) => {
  const button = event.target.closest('button');
  if (button && !button.closest('[role="menu"]')) vscode.setState?.({ focusKey: focusKey(button) });
});

function selectPage(tab) {
  closeChatMenu();
  const page = tab.dataset.page;
  vscode.postMessage({ page });
  for (const screen of screens) screen.hidden = screen.dataset.screen !== page;
  for (const item of tabs) {
    item.classList.toggle('selected', item === tab);
    if (item === tab) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  tab.focus();
}

document.addEventListener('click', (event) => {
  const tab = event.target.closest('button[data-page]');
  if (tab) { selectPage(tab); return; }
  if (event.target.closest('button[data-show-history]')) {
    selectPage(tabs.find((item) => item.dataset.page === 'history'));
    return;
  }
  const chat = event.target.closest('button[data-chat-action]');
  if (chat) { vscode.postMessage({ chatAction: chat.dataset.chatAction, chatId: chat.dataset.chatId }); return; }
  const button = event.target.closest('button[data-command]');
  if (button) vscode.postMessage({ command: button.dataset.command, provider: button.dataset.provider });
});
vscode.postMessage({ type: 'homeReady' });
</script></body></html>`;
}

/** Entrada opcional a la cuenta: no recibe ni muestra credenciales. */
export function renderAccountEntry(): string {
  const nonce = randomUUID();
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'"><style nonce="${nonce}">*{box-sizing:border-box}body{margin:0;background:var(--vscode-sideBar-background);color:var(--vscode-foreground);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)}main{padding:42px 16px 32px}.hero{text-align:center;margin:0 auto 32px}.logo{width:56px;height:56px;color:var(--vscode-textLink-foreground)}h1{font-size:24px;margin:20px 0 10px}.hero p,.step p{color:var(--vscode-descriptionForeground);line-height:1.5;margin:0}h2{font-size:1em;margin:0 0 12px}.steps{border:1px solid var(--vscode-panel-border);border-radius:5px;padding:0 12px}.step{display:flex;gap:12px;align-items:center;padding:16px 0;border-bottom:1px solid var(--vscode-panel-border)}.step:last-child{border:0}.number{border:1px solid var(--vscode-descriptionForeground);color:var(--vscode-descriptionForeground);border-radius:50%;width:24px;height:24px;display:grid;place-items:center;flex:none}.step:first-child .number{color:var(--vscode-textLink-foreground);border-color:currentColor}button{font:inherit;width:100%;margin-top:12px;padding:10px;border:1px solid var(--vscode-button-border,transparent);background:var(--vscode-button-background);color:var(--vscode-button-foreground);cursor:pointer}button.secondary{background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}button:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px}</style></head><body><main><div class="hero"><svg class="logo" viewBox="0 0 256 256" aria-hidden="true"><defs><path id="p" d="M128 119 C116 102 98 72 98 49 C98 8 158 8 158 49 C158 72 140 102 128 119 Z"/></defs><g fill="currentColor"><use href="#p"/><use href="#p" transform="rotate(72 128 128)"/><use href="#p" transform="rotate(144 128 128)"/><use href="#p" transform="rotate(216 128 128)"/><use href="#p" transform="rotate(288 128 128)"/></g></svg><h1>Bienvenido a AURA</h1><p>Trabaja con IA y protege la información sensible antes del envío.</p></div><h2>Primeros pasos</h2><div class="steps"><div class="step"><span class="number">1</span><div><strong>Configurar proveedor</strong><p>Añade tu primera conexión de IA.</p></div></div><div class="step"><span class="number">2</span><div><strong>Comprobar conexión</strong><p>Verifica que la configuración funciona.</p></div></div><div class="step"><span class="number">3</span><div><strong>Iniciar conversación</strong><p>Envía tu primer prompt protegido.</p></div></div></div><button data-command="aura.home.setup">Configurar proveedor</button><button class="secondary" data-command="aura.account.login">Iniciar sesión</button><button class="secondary" data-command="aura.account.create">Crear cuenta</button><button class="secondary" data-command="aura.home.guest">Continuar sin cuenta</button></main><script nonce="${nonce}">const vscode=acquireVsCodeApi();const saved=vscode.getState?.();if(saved?.focus){const found=[...document.querySelectorAll('button')].find(item=>item.dataset.page===saved.focus.page&&item.dataset.command===saved.focus.command&&item.dataset.provider===saved.focus.provider);found?.focus();}document.addEventListener('focusin',event=>{const item=event.target.closest('button');if(item)vscode.setState?.({focus:{page:item.dataset.page,command:item.dataset.command,provider:item.dataset.provider}});});document.addEventListener('click',event=>{const button=event.target.closest('button[data-command]');if(button)vscode.postMessage({command:button.dataset.command});});</script></body></html>`;
}
