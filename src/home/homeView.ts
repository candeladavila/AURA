import { randomUUID } from "node:crypto";
import type * as vscode from "vscode";
import type { ProviderView } from "../providers/providersService";
import type { Chat } from "../persistence/chatStore";

type Summary = { id?: string; name: string; status: "valid" | "invalid" | "unchecked" | "missing" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/** El HTML solo recibe nombres, estados y títulos enmascarados, nunca claves ni mensajes. */
export function renderHome(providers: readonly Summary[], chats: readonly Pick<Chat, "title" | "lastActivityAt">[] = [], nonce = randomUUID()): string {
  const labels = { valid: "Conectado", invalid: "Error de conexión", unchecked: "Sin comprobar", missing: "Sin clave" };
  const rows = providers.map((p) => `<li><span>${escapeHtml(p.name)}</span><span class="status ${p.status}"><span aria-hidden="true">●</span> ${labels[p.status]}</span></li>`).join("");
  const management = providers.map((p) => `<li><span>${escapeHtml(p.name)}</span><div class="provider-actions"><button data-command="aura.providers.testConnection" data-provider="${escapeHtml(p.id ?? "")}">Comprobar conexión</button><button data-command="aura.providers.edit" data-provider="${escapeHtml(p.id ?? "")}">Editar</button><button data-command="aura.providers.delete" data-provider="${escapeHtml(p.id ?? "")}">Eliminar</button></div></li>`).join("");
  const recent = chats.slice(0, 5).map((chat) => `<li><svg class="chat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 4h16v12H9l-5 4z"/></svg><span><span class="chat-title">${escapeHtml(chat.title)}</span><small>${escapeHtml(new Date(chat.lastActivityAt).toLocaleDateString("es-ES"))}</small></span></li>`).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'"><style nonce="${nonce}">
  *{box-sizing:border-box} body{margin:0;color:var(--vscode-foreground);background:var(--vscode-sideBar-background);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)} button{font:inherit;color:inherit;cursor:pointer} button:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px} .nav{display:flex;gap:24px;padding:0 16px;border-bottom:1px solid var(--vscode-panel-border);overflow-x:auto}.nav button{white-space:nowrap;background:none;border:0;padding:16px 0;color:var(--vscode-descriptionForeground)} .nav .selected{color:var(--vscode-textLink-foreground);border-bottom:2px solid var(--vscode-textLink-foreground);font-weight:600}.nav button:disabled{opacity:.6;cursor:default}main{padding:24px 16px 32px}.brand{display:flex;align-items:center;gap:14px;margin:0 0 34px;font-size:24px;font-weight:700;letter-spacing:.03em}.logo{width:26px;height:26px;color:var(--vscode-textLink-foreground)}.shield{margin-left:auto;color:var(--vscode-textLink-foreground)} section{margin-bottom:28px}.heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}h2{font-size:1em;margin:0;font-weight:600}.icon-button{border:0;background:none;color:var(--vscode-textLink-foreground);font-size:24px;line-height:1;padding:2px 6px}.providers{border:1px solid var(--vscode-panel-border);border-radius:5px;list-style:none;padding:0;margin:0;overflow:hidden}.providers li{display:flex;gap:12px;justify-content:space-between;align-items:center;padding:15px 12px;border-bottom:1px solid var(--vscode-panel-border);min-width:0}.providers li:last-child{border-bottom:0}.providers li>span:first-child{min-width:0;overflow-wrap:anywhere;font-weight:600}.status{text-align:right;font-size:.9em;color:var(--vscode-descriptionForeground)}.status.valid{color:var(--vscode-testing-iconPassed)}.status.invalid{color:var(--vscode-errorForeground)}.status.unchecked,.status.missing{color:var(--vscode-editorWarning-foreground)}.recent{list-style:none;margin:0;padding:0}.recent li{display:flex;gap:12px;padding:14px 4px;border-bottom:1px solid var(--vscode-panel-border);overflow-wrap:anywhere}.chat-icon{width:20px;height:20px;flex:none;color:var(--vscode-descriptionForeground)}.chat-title{display:block}small{display:block;color:var(--vscode-descriptionForeground);margin-top:5px}.empty{color:var(--vscode-descriptionForeground);line-height:1.5}.link{border:0;background:none;color:var(--vscode-textLink-foreground);padding:4px 0;text-align:left}.account{display:flex;flex-wrap:wrap;gap:8px 16px}.account button{border:0;background:none;color:var(--vscode-textLink-foreground);padding:4px 0}@media(max-width:300px){.nav{gap:14px}.providers li{align-items:flex-start;flex-wrap:wrap}.status{text-align:left}}
  .page[hidden]{display:none}.provider-actions{display:flex;flex-wrap:wrap;gap:8px}.provider-actions button{background:none;border:0;color:var(--vscode-textLink-foreground);padding:4px}.management li{display:block}.nav button{cursor:pointer}
  </style></head><body><nav class="nav" aria-label="Navegación de AURA"><button class="selected" data-page="home" aria-current="page">Inicio</button><button data-page="providers">Proveedores</button><button data-page="history">Historial</button></nav><main><div class="page" data-screen="home"><div class="brand"><svg class="logo" viewBox="0 0 256 256" aria-hidden="true"><defs><path id="p" d="M128 119 C116 102 98 72 98 49 C98 8 158 8 158 49 C158 72 140 102 128 119 Z"/></defs><g fill="currentColor"><use href="#p"/><use href="#p" transform="rotate(72 128 128)"/><use href="#p" transform="rotate(144 128 128)"/><use href="#p" transform="rotate(216 128 128)"/><use href="#p" transform="rotate(288 128 128)"/></g></svg><span>AURA</span><svg class="shield" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" role="img" aria-label="El enmascaramiento se realiza en local"><title>El enmascaramiento se realiza en local</title><path d="M12 2 3.5 5.5v5.7c0 5 3.4 8.6 8.5 10.8 5.1-2.2 8.5-5.8 8.5-10.8V5.5z"/><path d="m8 12 2.7 2.7L16.5 9"/></svg></div><section><div class="heading"><h2>Proveedores</h2><button class="icon-button" data-command="aura.providers.add" aria-label="Añadir proveedor">+</button></div>${rows ? `<ul class="providers">${rows}</ul>` : '<p class="empty">Todavía no has configurado ningún proveedor.</p><button class="link" data-command="aura.providers.add">Añadir proveedor</button>'}</section><section><div class="heading"><h2>Conversaciones recientes</h2><button class="icon-button" data-command="aura.chat.open" aria-label="Abrir chat">+</button></div>${recent ? `<ul class="recent">${recent}</ul><p class="empty">La vista para recuperar conversaciones anteriores aún no está disponible.</p>` : '<p class="empty">Aún no hay conversaciones. Abre el chat para empezar.</p>'}<button class="link" data-command="aura.chat.open">Abrir chat</button></section><section><div class="heading"><h2>Cuenta</h2></div><div class="account"><button data-command="aura.account.create">Crear cuenta</button><button data-command="aura.account.login">Iniciar sesión</button><button data-command="aura.account.logout">Cerrar sesión</button></div></section></div><section class="page" data-screen="providers" hidden><div class="heading"><h2>Proveedores de IA</h2><button class="icon-button" data-command="aura.providers.add" aria-label="Añadir proveedor">+</button></div>${management ? `<ul class="providers management">${management}</ul>` : '<p class="empty">Todavía no has configurado ningún proveedor.</p><button class="link" data-command="aura.providers.add">Añadir proveedor</button>'}</section><section class="page" data-screen="history" hidden><div class="heading"><h2>Historial</h2></div>${recent ? `<ul class="recent">${recent}</ul>` : '<p class="empty">Aún no hay conversaciones.</p>'}<p class="empty">La vista para recuperar conversaciones anteriores aún no está disponible.</p></section></main><script nonce="${nonce}">const vscode=acquireVsCodeApi();document.addEventListener('click',event=>{const tab=event.target.closest('button[data-page]');if(tab){document.querySelectorAll('[data-screen]').forEach(page=>page.hidden=page.dataset.screen!==tab.dataset.page);document.querySelectorAll('[data-page]').forEach(item=>{item.classList.toggle('selected',item===tab);if(item===tab)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});return;}const button=event.target.closest('button[data-command]');if(button)vscode.postMessage({command:button.dataset.command,provider:button.dataset.provider});});</script></body></html>`;
}

/** Entrada opcional a la cuenta: no recibe ni muestra credenciales. */
function renderAccountEntry(): string {
  const nonce = randomUUID();
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'"><style nonce="${nonce}">*{box-sizing:border-box}body{margin:0;background:var(--vscode-sideBar-background);color:var(--vscode-foreground);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size)}main{padding:42px 16px 32px}.hero{text-align:center;margin:0 auto 32px}.logo{width:56px;height:56px;color:var(--vscode-textLink-foreground)}h1{font-size:24px;margin:20px 0 10px}.hero p,.step p{color:var(--vscode-descriptionForeground);line-height:1.5;margin:0}h2{font-size:1em;margin:0 0 12px}.steps{border:1px solid var(--vscode-panel-border);border-radius:5px;padding:0 12px}.step{display:flex;gap:12px;align-items:center;padding:16px 0;border-bottom:1px solid var(--vscode-panel-border)}.step:last-child{border:0}.number{border:1px solid var(--vscode-descriptionForeground);color:var(--vscode-descriptionForeground);border-radius:50%;width:24px;height:24px;display:grid;place-items:center;flex:none}.step:first-child .number{color:var(--vscode-textLink-foreground);border-color:currentColor}button{font:inherit;width:100%;margin-top:12px;padding:10px;border:1px solid var(--vscode-button-border,transparent);background:var(--vscode-button-background);color:var(--vscode-button-foreground);cursor:pointer}button.secondary{background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}button:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px}</style></head><body><main><div class="hero"><svg class="logo" viewBox="0 0 256 256" aria-hidden="true"><defs><path id="p" d="M128 119 C116 102 98 72 98 49 C98 8 158 8 158 49 C158 72 140 102 128 119 Z"/></defs><g fill="currentColor"><use href="#p"/><use href="#p" transform="rotate(72 128 128)"/><use href="#p" transform="rotate(144 128 128)"/><use href="#p" transform="rotate(216 128 128)"/><use href="#p" transform="rotate(288 128 128)"/></g></svg><h1>Bienvenido a AURA</h1><p>Trabaja con IA y protege la información sensible antes del envío.</p></div><h2>Primeros pasos</h2><div class="steps"><div class="step"><span class="number">1</span><div><strong>Configurar proveedor</strong><p>Añade tu primera conexión de IA.</p></div></div><div class="step"><span class="number">2</span><div><strong>Comprobar conexión</strong><p>Verifica que la configuración funciona.</p></div></div><div class="step"><span class="number">3</span><div><strong>Iniciar conversación</strong><p>Envía tu primer prompt protegido.</p></div></div></div><button data-command="aura.home.setup">Configurar proveedor</button><button class="secondary" data-command="aura.account.login">Iniciar sesión</button><button class="secondary" data-command="aura.account.create">Crear cuenta</button><button class="secondary" data-command="aura.home.guest">Continuar sin cuenta</button></main><script nonce="${nonce}">const vscode=acquireVsCodeApi();document.addEventListener('click',event=>{const button=event.target.closest('button[data-command]');if(button)vscode.postMessage({command:button.dataset.command});});</script></body></html>`;
}

const allowed = new Set(["aura.providers.focus", "aura.providers.add", "aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete", "aura.chat.open", "aura.account.create", "aura.account.login", "aura.account.logout"]);

export function registerHomeView(api: typeof vscode, deps: { listProviders(): Promise<readonly ProviderView[]>; listChats(): Chat[]; onChanged(listener: () => void): vscode.Disposable; isSignedIn?(): Promise<boolean> }): vscode.Disposable[] {
  let guest = false;
  let refresh: (() => void) | undefined;
  const registration = api.window.registerWebviewViewProvider("aura.home", {
    resolveWebviewView(view) {
      view.webview.options = { enableScripts: true };
      let generation = 0;
      let providerIds = new Set<string>();
      const update = async () => {
        const revision = ++generation;
        try {
          const signedIn = await (deps.isSignedIn?.() ?? Promise.resolve(true));
          if (revision !== generation) return;
          if (!signedIn && !guest) { view.webview.html = renderAccountEntry(); return; }
          const providers = await deps.listProviders();
          if (revision !== generation) return;
          providerIds = new Set(providers.map((p) => p.id));
          const summaries: Summary[] = providers.map((p) => ({ id: p.id, name: p.name, status: p.maskedApiKey === undefined ? "missing" : p.status }));
          view.webview.html = renderHome(summaries, deps.listChats());
        } catch {
          if (revision === generation) view.webview.html = renderHome([], deps.listChats());
        }
      };
      refresh = () => { void update(); };
      view.webview.onDidReceiveMessage((message: unknown) => {
        if (typeof message !== "object" || message === null) return;
        const command = Reflect.get(message, "command");
        if (command === "aura.home.guest") { guest = true; refresh?.(); return; }
        if (command === "aura.home.setup") {
          guest = true;
          void Promise.resolve(api.commands.executeCommand("aura.providers.add")).finally(() => refresh?.());
          return;
        }
        if (typeof command !== "string" || !allowed.has(command)) return;
        const needsProvider = ["aura.providers.testConnection", "aura.providers.edit", "aura.providers.delete"].includes(command);
        const provider = Reflect.get(message, "provider");
        if (needsProvider && (typeof provider !== "string" || !providerIds.has(provider))) return;
        void Promise.resolve(needsProvider ? api.commands.executeCommand(command, { id: provider }) : api.commands.executeCommand(command)).finally(() => {
          if (command === "aura.account.logout") guest = false;
          if (command.startsWith("aura.account.")) refresh?.();
        });
      });
      view.onDidChangeVisibility(() => { if (view.visible) refresh?.(); });
      view.onDidDispose(() => { refresh = undefined; generation++; });
      refresh();
    },
  });
  return [registration, deps.onChanged(() => refresh?.())];
}
