import { supportsMonthlySpend } from "../providers/monthlySpend";

const unavailable: ReadonlyMap<string, string> = new Map([
  ["gemini", "Google Cloud Billing publica el gasto por proyecto y servicio."],
  ["groq", "Groq Console publica el gasto de la organización y de sus proyectos."],
  ["deepseek", "La API pública de DeepSeek ofrece el saldo de la cuenta."],
]);

export function monthlySpendHtml(id: string | undefined): string {
  if (!id || !supportsMonthlySpend(id)) {
    const detail = id ? unavailable.get(id) : undefined;
    return `<div class="usage"><span>Consumo por clave no disponible.${detail ? ` ${detail}` : ""}</span></div>`;
  }
  return `<div class="usage" data-billing-provider="${id}">
    <div role="status" aria-live="polite" data-billing-status>Consulta el gasto mensual de una API key o de la organización.</div>
    <progress aria-label="Gasto frente al presupuesto mensual" hidden></progress>
    <div class="provider-actions">
      <button type="button" data-billing-action="refresh">Consultar gasto</button>
      <button type="button" data-billing-action="configure">Configurar presupuesto</button>
    </div>
  </div>`;
}

export const monthlySpendStyle = `
  .usage progress{display:block;width:100%;margin-top:8px;accent-color:var(--vscode-progressBar-background)}
  .usage progress[hidden]{display:none}
  .usage{overflow-wrap:anywhere}
`;

export const monthlySpendScript = `
const billingPanels = new Map([...document.querySelectorAll('[data-billing-provider]')].map(
  (panel) => [panel.dataset.billingProvider, panel],
));
const usd = new Intl.NumberFormat('es', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
document.addEventListener('click', (event) => {
  const action = event.target.closest('button[data-billing-action]');
  if (!action || action.disabled) return;
  const panel = action.closest('[data-billing-provider]');
  if (action.dataset.billingAction === 'refresh') {
    panel.querySelector('[data-billing-status]').textContent = 'Consultando el gasto mensual…';
    panel.querySelector('progress').hidden = true;
  }
  vscode.postMessage({ billingAction: action.dataset.billingAction, provider: panel.dataset.billingProvider });
});
window.addEventListener('message', ({ data }) => {
  if (data?.type !== 'monthlySpend') return;
  const panel = billingPanels.get(data.provider);
  if (!panel) return;
  const { result } = data;
  const status = panel.querySelector('[data-billing-status]');
  const progress = panel.querySelector('progress');
  progress.hidden = true;
  const messages = {
    unconfigured: 'Consumo no disponible. Configura la credencial y el presupuesto.',
    permission: 'Consumo no disponible. Revisa la credencial y los permisos de facturación.',
    'no-data': result.scope === 'api-key'
      ? 'El proveedor aún no ha publicado gasto para el identificador de esta clave durante el mes.'
      : 'Consumo no disponible. El proveedor aún no ha publicado datos para este mes.',
    error: 'Consumo no disponible. No se pudo consultar la facturación. Vuelve a intentarlo.',
  };
  if (result.budget === undefined) {
    status.textContent = messages[result.status];
    return;
  }
  const date = new Date(result.month + '-01T00:00:00Z');
  const month = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  const scope = result.scope === 'api-key' ? 'API key' : 'Organización';
  const period = ' · ' + scope + ' · ' + month + ' (UTC)';
  if (result.status !== 'available') {
    status.textContent = messages[result.status] + ' Presupuesto: ' + usd.format(result.budget) + period;
    return;
  }
  status.textContent = usd.format(result.amount) + ' de ' + usd.format(result.budget)
    + period
    + (result.amount > result.budget ? ' · Presupuesto superado' : '');
  progress.setAttribute('max', String(result.budget));
  progress.setAttribute('value', String(Math.max(0, Math.min(result.amount, result.budget))));
  progress.hidden = false;
});
`;
