/** Menú compartido por los historiales de Inicio y del chat. Sus acciones se validan en la extensión. */
export const chatMenuHtml = `<div class="chat-context-menu" id="chat-context-menu" role="menu" aria-label="Acciones de la conversación" hidden>
  <button type="button" role="menuitem" tabindex="-1" data-menu-action="renameChat">Renombrar</button>
  <button type="button" role="menuitem" tabindex="-1" data-menu-action="deleteChat">Eliminar</button>
</div>`;

export const chatMenuStyles = `
.saved-chat-row{border-radius:16px;transition:background-color 140ms ease}
.saved-chat-row:is(:hover,[aria-expanded="true"]){
  background-color:var(--vscode-list-hoverBackground,color-mix(in srgb,currentColor 8%,transparent));
}
.chat-context-menu{
  position:fixed;z-index:10;min-width:120px;padding:4px;
  border:1px solid var(--vscode-menu-border,var(--vscode-panel-border,transparent));border-radius:8px;
  background:var(--vscode-menu-background,var(--vscode-sideBar-background));
  color:var(--vscode-menu-foreground,var(--vscode-foreground));
  box-shadow:0 2px 8px var(--vscode-widget-shadow,transparent);
}
.chat-context-menu[hidden]{display:none}
.chat-context-menu button{
  display:block;width:100%;border:0;border-radius:4px;padding:6px 12px;
  background:transparent;color:inherit;text-align:start;font:inherit;cursor:pointer;
}
.chat-context-menu button:is(:hover,:focus-visible){
  background:var(--vscode-menu-selectionBackground,var(--vscode-list-hoverBackground));
  color:var(--vscode-menu-selectionForeground,var(--vscode-foreground));
}
@media(prefers-reduced-motion:reduce){.saved-chat-row{transition:none}}
`;

export const chatMenuScript = `
function bindChatMenu(sendAction) {
  const menu = document.getElementById('chat-context-menu');
  const actions = [...menu.querySelectorAll('button')];
  let trigger;

  function close(restoreFocus = false) {
    if (!trigger) return;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && trigger.isConnected) trigger.focus();
    trigger = undefined;
  }

  function open(event, keyboard) {
    const row = event.target.closest('button[data-chat-menu]');
    if (!row || row.disabled) return;
    event.preventDefault();
    close();
    trigger = row;
    row.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    const rect = row.getBoundingClientRect();
    const x = keyboard ? rect.left : event.clientX;
    const y = keyboard ? rect.bottom : event.clientY;
    menu.style.left = Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4)) + 'px';
    menu.style.top = Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4)) + 'px';
    actions[0].focus();
  }

  document.addEventListener('contextmenu', (event) => open(event, false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) open(event, true);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target)) close();
  });
  window.addEventListener('resize', () => close(true));
  document.addEventListener('scroll', () => close(), true);

  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      close(true);
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const current = actions.indexOf(document.activeElement);
      const step = event.key === 'ArrowUp' ? -1 : 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? actions.length - 1
        : (current + step + actions.length) % actions.length;
      actions[next].focus();
    }
  });
  for (const action of actions) {
    action.addEventListener('click', () => {
      if (!trigger || trigger.disabled) return;
      const chatId = trigger.dataset.chatId;
      close(true);
      sendAction(action.dataset.menuAction, chatId);
    });
  }
  return close;
}
`;
