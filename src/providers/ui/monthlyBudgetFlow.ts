import type { window } from "vscode";
import { validBudget, type MonthlyBudget } from "../monthlyBudget";
import type { SpendProvider } from "../monthlySpend";

type BudgetUi = Pick<typeof window, "showQuickPick" | "showInputBox" | "showWarningMessage">;

/** La credencial se pide en un diálogo nativo y nunca se rellena con el valor anterior. */
export async function configureMonthlyBudget(
  ui: BudgetUi, billing: MonthlyBudget, provider: SpendProvider,
): Promise<boolean> {
  const providerName = provider === "openai" ? "OpenAI" : "Anthropic";
  const current = await billing.getBudget(provider);
  let replaceKey = true;
  if (current !== undefined) {
    const action = await ui.showQuickPick([
      "Editar presupuesto", "Sustituir credencial y presupuesto", "Quitar configuración",
    ], { title: `Gasto mensual de ${providerName}` });
    if (action === undefined) return false;
    if (action === "Quitar configuración") {
      const choice = await ui.showWarningMessage(
        `¿Quitar la configuración de gasto de ${providerName}?`, { modal: true }, "Quitar",
      );
      if (choice !== "Quitar") return false;
      await billing.remove(provider);
      return true;
    }
    replaceKey = action === "Sustituir credencial y presupuesto";
  }
  const parseBudget = (value: string) => /^\d+(?:[.,]\d{1,2})?$/.test(value.trim())
    ? Number(value.trim().replace(",", ".")) : NaN;
  const value = await ui.showInputBox({
    title: `Presupuesto mensual de ${providerName}`,
    prompt: "Presupuesto local en USD para la organización de la credencial",
    ...(current !== undefined && !replaceKey ? { value: String(current) } : {}),
    validateInput: (input) => validBudget(parseBudget(input)) ? undefined : "Introduce un importe positivo en USD con hasta dos decimales.",
  });
  if (value === undefined) return false;
  let key: string | undefined;
  if (replaceKey) {
    key = await ui.showInputBox({
      title: `Credencial de administración de ${providerName}`,
      prompt: "Usa una credencial con permisos para leer los costes de esta organización.",
      password: true,
      validateInput: (input) => /^\S+$/.test(input.trim()) ? undefined : "Introduce una credencial de administración válida.",
    });
    if (key === undefined) return false;
  }
  await billing.save(provider, parseBudget(value), key);
  return true;
}
