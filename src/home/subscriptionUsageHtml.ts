import type { SubscriptionProvider, SubscriptionUsage } from "../providers/subscriptionUsage";

export function subscriptionSnapshot(states: ReadonlyMap<SubscriptionProvider, SubscriptionUsage>): string {
  return JSON.stringify([...states]).replace(/</g, "\\u003c");
}

export const subscriptionUsageHtml = `
<section aria-labelledby="subscription-heading">
  <div class="heading"><h2 id="subscription-heading">Suscripciones</h2></div>
  <ul class="providers management">
    ${([["chatgpt", "ChatGPT", "Codex"], ["claude", "Claude", "Claude Code"]] as const).map(([id, name, client]) => `
      <li class="subscription-card" data-subscription-provider="${id}" data-subscription-name="${name}">
        <h3 data-subscription-title>Suscripción ${name}</h3>
        ${id === "chatgpt" ? '<div aria-live="polite" data-chatgpt-connection></div>' : ''}
        <div class="usage" aria-live="polite" data-subscription-status>Consulta las cuotas que publica ${client}.</div>
        <div class="provider-actions">
          <button type="button" data-subscription-action="refresh">Consultar cuotas</button>
          <button type="button" data-subscription-action="manage">Ver en ${name}</button>
          ${id === "chatgpt" ? `
            <button type="button" data-subscription-action="connect" hidden>Continuar con ChatGPT</button>
            <button type="button" data-subscription-action="models" hidden>Actualizar modelos de ChatGPT</button>
            <button type="button" data-subscription-action="disconnect" hidden>Desconectar ChatGPT</button>` : ""}
        </div>
      </li>`).join("")}
  </ul>
</section>`;

export const subscriptionUsageScript = `
const subscriptionCards = new Map([...document.querySelectorAll('[data-subscription-provider]')]
  .map(card => [card.dataset.subscriptionProvider, card]));
const remainingFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
const resetFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });
function renderSubscription(provider, result) {
  const card = subscriptionCards.get(provider);
  if (!card) return;
  const status = card.querySelector('[data-subscription-status]');
  card.querySelector('[data-subscription-title]').textContent =
    'Suscripción ' + card.dataset.subscriptionName + (result.plan ? ' ' + result.plan : '');
  status.replaceChildren();
  const message = (text) => {
    const line = document.createElement('div');
    line.textContent = text;
    status.append(line);
    return line;
  };
  if (result.status !== 'available') {
    message({
      loading: 'Consultando las cuotas…',
      unavailable: provider === 'chatgpt'
        ? 'Cuotas no disponibles. Comprueba que Codex esté instalado y conectado.'
        : 'Cuotas no disponibles. Configura la exportación local desde la barra de estado de Claude Code.',
      disconnected: 'Inicia sesión con ChatGPT en Codex para consultar tu plan.',
      unsupported: 'Consulta las cuotas desde una ventana local y de confianza.',
    }[result.status]);
    return;
  }
  if (!result.plan) message('Plan sin identificar.');
  if (result.capturedAt) message('Última lectura de Claude Code: ' + resetFormat.format(new Date(result.capturedAt)) + '.');
  else if (provider === 'chatgpt') message('Cuotas de la cuenta activa en Codex.');
  const activeWindows = result.windows.filter(window => !window.resetsAt || Date.parse(window.resetsAt) > Date.now());
  for (const limit of activeWindows) {
    const label = limit.label + ' · ' + remainingFormat.format(limit.remaining) + ' % disponible';
    const line = message(label + (limit.resetsAt ? ' · Reinicio ' + resetFormat.format(new Date(limit.resetsAt)) : ''));
    const progress = document.createElement('progress');
    progress.setAttribute('aria-label', label);
    progress.max = 100;
    progress.value = limit.remaining;
    line.append(progress);
  }
  message('Cuota mensual no disponible en esta fuente.');
  if (!activeWindows.length) message('El cliente oficial aún no ha publicado una ventana activa.');
}
window.addEventListener('message', ({ data }) => {
  if (data?.type === 'subscriptionUsage') renderSubscription(data.provider, data.result);
  if (data?.type === 'chatGptConnection') {
    const card = subscriptionCards.get('chatgpt');
    if (!card) return;
    const connected = data.connected === true;
    const supported = data.supported !== false;
    const account = data.accountHint ? ' Cuenta: ' + data.accountHint + '.' : '';
    const models = data.modelCount === 0 ? ' Actualiza el catálogo para ver los modelos del plan.' : '';
    card.querySelector('[data-chatgpt-connection]').textContent = !supported
      ? 'El envío con tu plan requiere una ventana local y de confianza.'
      : connected ? 'Plan conectado al chat de AURA.' + account + models : 'Conecta tu plan para usarlo en el chat de AURA.';
    card.querySelector('[data-subscription-action="connect"]').hidden = !supported || connected;
    card.querySelector('[data-subscription-action="disconnect"]').hidden = !supported || !connected;
    card.querySelector('[data-subscription-action="models"]').hidden = !supported || !connected;
  }
});
for (const [provider, result] of initialSubscriptions) renderSubscription(provider, result);
document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-subscription-action]');
  if (!button) return;
  const provider = button.closest('[data-subscription-provider]').dataset.subscriptionProvider;
  if (button.dataset.subscriptionAction === 'refresh') renderSubscription(provider, { status: 'loading' });
  vscode.postMessage({ subscriptionAction: button.dataset.subscriptionAction, provider });
});
`;
