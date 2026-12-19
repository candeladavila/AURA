import type { window } from "vscode";
import { validBudget, type MonthlyBudget } from "../monthlyBudget";
import { validBillingKeyId, type SpendProvider } from "../monthlySpend";

type BudgetUi = Pick<typeof window, "showQuickPick" | "showInputBox" | "showWarningMessage">;

/** La credencial se pide en un diálogo nativo y nunca se rellena con el valor anterior. */
export async function configureMonthlyBudget(
  ui: BudgetUi, billing: MonthlyBudget, provider: SpendProvider,
  providerExists: () => Promise<boolean> = async () => true,
): Promise<boolean> {
  const providerName = provider === "openai" ? "OpenAI" : "Anthropic";
  const revision = billing.revision(provider);
  const current = await billing.getConfiguration(provider);
  let replaceKey = true;
  let selectScope = true;
  if (current) {
    const action = await ui.showQuickPick([
      "Editar presupuesto", "Cambiar clave o ámbito", "Sustituir credencial y presupuesto", "Quitar configuración",
    ], { title: `Gasto mensual de ${providerName}`, ignoreFocusOut: true });
    if (action === undefined) return false;
    if (action === "Quitar configuración") {
      const choice = await ui.showWarningMessage(
        `¿Quitar la configuración de gasto de ${providerName}?`, { modal: true }, "Quitar",
      );
      if (choice !== "Quitar") return false;
      return billing.remove(provider, revision);
    }
    replaceKey = action === "Sustituir credencial y presupuesto";
    selectScope = replaceKey || action === "Cambiar clave o ámbito";
  }
  let apiKeyId: string | null | undefined;
  if (selectScope) {
    const scope = await ui.showQuickPick(["Una API key", "Organización"], {
      title: `Ámbito del gasto de ${providerName}`,
      ignoreFocusOut: true,
    });
    if (scope === undefined) return false;
    apiKeyId = null;
    if (scope === "Una API key") {
      const example = provider === "openai" ? "key_…" : "apikey_…";
      const input = await ui.showInputBox({
        title: `Identificador de la API key de ${providerName}`,
        prompt: `Usa el identificador de la clave en el panel del proveedor (${example}).`,
        password: true,
        ignoreFocusOut: true,
        validateInput: (value) => validBillingKeyId(provider, value.trim())
          ? undefined : `Introduce un identificador de clave válido (${example}).`,
      });
      if (input === undefined) return false;
      apiKeyId = input.trim();
    }
  }
  const scope = selectScope ? (apiKeyId ? "api-key" : "organization") : current?.scope;
  const parseBudget = (value: string) => /^\d+(?:[.,]\d{1,2})?$/.test(value.trim())
    ? Number(value.trim().replace(",", ".")) : NaN;
  const value = await ui.showInputBox({
    title: `Presupuesto mensual de ${providerName}`,
    prompt: scope === "api-key" ? "Presupuesto local en USD para esta API key" : "Presupuesto local en USD para esta organización",
    ignoreFocusOut: true,
    ...(current && !selectScope ? { value: String(current.budget) } : {}),
    validateInput: (input) => validBudget(parseBudget(input)) ? undefined : "Introduce un importe positivo en USD con hasta dos decimales.",
  });
  if (value === undefined) return false;
  let key: string | undefined;
  if (replaceKey) {
    key = await ui.showInputBox({
      title: `Credencial de administración de ${providerName}`,
      prompt: "Usa una credencial con permisos para leer los costes de esta organización.",
      password: true,
      ignoreFocusOut: true,
      validateInput: (input) => /^\S+$/.test(input.trim()) ? undefined : "Introduce una credencial de administración válida.",
    });
    if (key === undefined) return false;
  }
  if (!await providerExists()) return false;
  return billing.save(provider, parseBudget(value), key, apiKeyId, revision);
}
