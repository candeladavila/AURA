import type { SecretStorage } from "vscode";
import { fetchMonthlySpend, type SpendProvider, type SpendResult } from "./monthlySpend";

type SpendPeriod = { budget: number; month: string; scope: "organization"; currency: "USD" };
export type MonthlyBudgetView = { status: "unconfigured" | "error" } | (SpendResult & SpendPeriod);

type Config = { adminKey: string; budget: number };
type ReadSpend = (provider: SpendProvider, adminKey: string, now: Date) => Promise<SpendResult>;

const storageKey = (provider: SpendProvider) => `aura.billing.organization.${provider}`;

export function validBudget(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 0.01
    && amount <= Number.MAX_SAFE_INTEGER / 100;
}

export class MonthlyBudget {
  constructor(
    private readonly secrets: Pick<SecretStorage, "get" | "store" | "delete">,
    private readonly readSpend: ReadSpend = fetchMonthlySpend,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getBudget(provider: SpendProvider): Promise<number | undefined> {
    return (await this.config(provider))?.budget;
  }

  async save(provider: SpendProvider, budget: number, replacementKey?: string): Promise<void> {
    if (!validBudget(budget)) throw new Error("Introduce un presupuesto mensual válido.");
    const adminKey = replacementKey?.trim() || (await this.config(provider))?.adminKey;
    if (!adminKey || /\s/.test(adminKey)) throw new Error("Introduce una credencial de administración válida.");
    // El presupuesto y la credencial que identifica su organización se sustituyen juntos.
    await this.secrets.store(storageKey(provider), JSON.stringify({ adminKey, budget }));
  }

  async remove(provider: SpendProvider): Promise<void> {
    await this.secrets.delete(storageKey(provider));
  }

  async read(provider: SpendProvider): Promise<MonthlyBudgetView> {
    try {
      const config = await this.config(provider);
      if (!config) return { status: "unconfigured" };
      const now = this.now();
      const result = await this.readSpend(provider, config.adminKey, now);
      return {
        ...result, budget: config.budget, month: now.toISOString().slice(0, 7),
        scope: "organization", currency: "USD",
      };
    } catch {
      return { status: "error" };
    }
  }

  private async config(provider: SpendProvider): Promise<Config | undefined> {
    const stored = await this.secrets.get(storageKey(provider));
    if (stored === undefined) return undefined;
    const value = JSON.parse(stored) as Partial<Config> | null;
    if (!value || typeof value.adminKey !== "string" || !value.adminKey || /\s/.test(value.adminKey) || !validBudget(value.budget)) {
      throw new Error("La configuración de facturación no es válida.");
    }
    return { adminKey: value.adminKey, budget: value.budget };
  }
}
