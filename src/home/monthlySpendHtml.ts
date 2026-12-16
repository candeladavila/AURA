import type { MonthlyBudgetView } from "../providers/monthlyBudget";
import { supportsMonthlySpend, type SpendProvider } from "../providers/monthlySpend";

export type BillingPanelState = MonthlyBudgetView | { status: "loading" };

export function billingSnapshot(states: ReadonlyMap<SpendProvider, BillingPanelState>): string {
  return JSON.stringify([...states]).replace(/</g, "\\u003c");
}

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
const utcDate = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
document.addEventListener('click', (event) => {
  const action = event.target.closest('button[data-billing-action]');
  if (!action || action.disabled) return;
  const panel = action.closest('[data-billing-provider]');
  if (action.dataset.billingAction === 'refresh') {
    renderBilling(panel.dataset.billingProvider, { status: 'loading' });
  }
  vscode.postMessage({ billingAction: action.dataset.billingAction, provider: panel.dataset.billingProvider });
});
function renderBilling(provider, result) {
  const panel = billingPanels.get(provider);
  if (!panel) return;
  const status = panel.querySelector('[data-billing-status]');
  const progress = panel.querySelector('progress');
  progress.hidden = true;
  const messages = {
    loading: 'Consultando el gasto mensual…',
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
  let cutoff = '';
  if (provider === 'anthropic' && result.scope === 'organization') {
    const through = result.through ? utcDate.format(new Date(result.through + 'T00:00:00Z')) : '';
    cutoff = through
      ? ' · Días cerrados hasta el ' + through + ' (UTC). El último día puede estar incompleto.'
      : ' · El informe solo incluye días UTC cerrados.';
  }
  if (result.status !== 'available') {
    status.textContent = messages[result.status] + ' Presupuesto: ' + usd.format(result.budget) + period + cutoff;
    return;
  }
  status.textContent = usd.format(result.amount) + ' de ' + usd.format(result.budget)
    + period
    + (result.amount > result.budget ? ' · Presupuesto superado' : '') + cutoff;
  progress.setAttribute('max', String(result.budget));
  progress.setAttribute('value', String(Math.max(0, Math.min(result.amount, result.budget))));
  progress.hidden = false;
}
window.addEventListener('message', ({ data }) => {
  if (data?.type === 'monthlySpend') renderBilling(data.provider, data.result);
});
for (const [provider, result] of initialBilling) renderBilling(provider, result);
if (billingPanels.size) vscode.postMessage({ billingAction: 'ready' });
`;
