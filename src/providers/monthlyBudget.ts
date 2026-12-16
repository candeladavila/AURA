import type { SecretStorage } from "vscode";
import { fetchMonthlySpend, validBillingKeyId, type SpendProvider, type SpendResult } from "./monthlySpend";

type BudgetSummary = { budget: number; scope: "organization" | "api-key" };
type SpendPeriod = BudgetSummary & { month: string; currency: "USD"; through?: string };
export type MonthlyBudgetView = { status: "unconfigured" | "error" } | (SpendResult & SpendPeriod);

type Config = { adminKey: string; budget: number; apiKeyId?: string };
type ReadSpend = (provider: SpendProvider, adminKey: string, now: Date, apiKeyId?: string) => Promise<SpendResult>;

const storageKey = (provider: SpendProvider) => `aura.billing.organization.${provider}`;

function summarize(config: Config): BudgetSummary {
  return { budget: config.budget, scope: config.apiKeyId ? "api-key" : "organization" };
}

export function validBudget(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 0.01
    && amount <= Number.MAX_SAFE_INTEGER / 100;
}

export class MonthlyBudget {
  private readonly revisions = new Map<SpendProvider, number>();
  private pending = Promise.resolve();

  constructor(
    private readonly secrets: Pick<SecretStorage, "get" | "store" | "delete">,
    private readonly readSpend: ReadSpend = (provider, adminKey, now, apiKeyId) =>
      fetchMonthlySpend(provider, adminKey, now, fetch, apiKeyId),
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getConfiguration(provider: SpendProvider): Promise<BudgetSummary | undefined> {
    const config = await this.config(provider);
    return config && summarize(config);
  }

  revision(provider: SpendProvider): number {
    return this.revisions.get(provider) ?? 0;
  }

  /** Un identificador nulo selecciona la organización. Si se omite, se conserva el ámbito actual. */
  save(
    provider: SpendProvider, budget: number, replacementKey?: string, apiKeyId?: string | null,
    revision = this.revision(provider),
  ): Promise<boolean> {
    return this.mutate(async () => {
      if (revision !== this.revision(provider)) return false;
      if (!validBudget(budget)) throw new Error("Introduce un presupuesto mensual válido.");
      if (typeof apiKeyId === "string" && !validBillingKeyId(provider, apiKeyId)) {
        throw new Error("Introduce un identificador de clave válido.");
      }
      const current = await this.config(provider);
      const adminKey = replacementKey?.trim() || current?.adminKey;
      if (!adminKey || /\s/.test(adminKey)) throw new Error("Introduce una credencial de administración válida.");
      const target = apiKeyId === undefined ? current?.apiKeyId : apiKeyId ?? undefined;
      await this.secrets.store(storageKey(provider), JSON.stringify({ adminKey, budget, apiKeyId: target }));
      return true;
    });
  }

  remove(provider: SpendProvider, revision = this.revision(provider)): Promise<boolean> {
    return this.mutate(async () => {
      if (revision !== this.revision(provider)) return false;
      await this.secrets.delete(storageKey(provider));
      this.revisions.set(provider, revision + 1);
      return true;
    });
  }

  private mutate<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    this.pending = result.then(() => undefined, () => undefined);
    return result;
  }

  async read(provider: SpendProvider): Promise<MonthlyBudgetView> {
    try {
      const config = await this.config(provider);
      if (!config) return { status: "unconfigured" };
      const now = this.now();
      const result = config.apiKeyId
        ? await this.readSpend(provider, config.adminKey, now, config.apiKeyId)
        : await this.readSpend(provider, config.adminKey, now);
      const through = provider === "anthropic" && config.apiKeyId === undefined && now.getUTCDate() > 1
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1)).toISOString().slice(0, 10)
        : undefined;
      return {
        ...result, ...summarize(config), month: now.toISOString().slice(0, 7), currency: "USD",
        ...(through ? { through } : {}),
      };
    } catch {
      return { status: "error" };
    }
  }

  private async config(provider: SpendProvider): Promise<Config | undefined> {
    const stored = await this.secrets.get(storageKey(provider));
    if (stored === undefined) return undefined;
    const value = JSON.parse(stored) as Partial<Config> | null;
    if (!value || typeof value.adminKey !== "string" || !value.adminKey || /\s/.test(value.adminKey)
      || !validBudget(value.budget) || (value.apiKeyId !== undefined && !validBillingKeyId(provider, value.apiKeyId))) {
      throw new Error("La configuración de facturación no es válida.");
    }
    const { adminKey, budget, apiKeyId } = value;
    return apiKeyId === undefined ? { adminKey, budget } : { adminKey, budget, apiKeyId };
  }
}
