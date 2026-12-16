export type SubscriptionProvider = "chatgpt" | "claude";
export type SubscriptionWindow = { label: string; remaining: number; resetsAt?: string };
export type SubscriptionUsage =
  | { status: "available"; plan?: string; windows: SubscriptionWindow[]; capturedAt?: string }
  | { status: "unavailable" | "unsupported" | "disconnected" | "loading" };

export function isSubscriptionProvider(value: unknown): value is SubscriptionProvider {
  return value === "chatgpt" || value === "claude";
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

const chatgptPlans = new Map([
  ["plus", "Plus"], ["pro", "Pro"], ["go", "Go"], ["team", "Team"], ["business", "Business"],
  ["enterprise", "Enterprise"], ["edu", "Edu"],
]);
const claudePlans = new Map([
  ["pro", "Pro"], ["max", "Max"], ["max_5x", "Max 5×"], ["max_20x", "Max 20×"], ["ultra", "Ultra"],
  ["team", "Team"], ["enterprise", "Enterprise"],
]);

function windowFrom(label: string, used: unknown, reset: unknown, now: number): SubscriptionWindow | undefined {
  if (typeof used !== "number" || !Number.isFinite(used) || used < 0 || used > 100) return undefined;
  const remaining = 100 - used;
  if (reset === undefined || reset === null) return { label, remaining };
  if (typeof reset !== "number" || !Number.isFinite(reset) || reset * 1000 <= now || reset > 253402300799) return undefined;
  return { label, remaining, resetsAt: new Date(reset * 1000).toISOString() };
}

function codexWindow(value: unknown, now: number): SubscriptionWindow | undefined {
  const item = object(value);
  const minutes = item?.windowDurationMins;
  if (typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 1) return undefined;
  const label = minutes % 1440 === 0 ? `${minutes / 1440} días`
    : minutes % 60 === 0 ? `${minutes / 60} horas` : `${minutes} minutos`;
  return windowFrom(minutes === 1440 ? "Diaria" : minutes === 10080 ? "Semanal" : label,
    item?.usedPercent, item?.resetsAt, now);
}

/** Presenta las ventanas de Codex sin mezclar otros ámbitos de consumo de la cuenta. */
export function fromCodexAccount(accountResponse: unknown, limitResponse: unknown, now: number): SubscriptionUsage {
  const account = object(object(accountResponse)?.account);
  if (account?.type !== "chatgpt") return { status: "disconnected" };
  const response = object(limitResponse);
  const single = object(response?.rateLimits);
  const bucket = object(object(response?.rateLimitsByLimitId)?.codex)
    ?? (single?.limitId === "codex" || single?.limitId === undefined ? single : undefined);
  const windows = [codexWindow(bucket?.primary, now), codexWindow(bucket?.secondary, now)]
    .filter((entry) => entry !== undefined);
  const plan = typeof account.planType === "string" ? chatgptPlans.get(account.planType) : undefined;
  return { status: "available", ...(plan ? { plan } : {}), windows };
}

/** Lee solo los campos exportados por la barra de estado local de Claude Code. */
export function fromClaudeSnapshot(snapshot: unknown, now: number): SubscriptionUsage {
  const data = object(snapshot);
  if (!data || typeof data.capturedAt !== "number" || !Number.isFinite(data.capturedAt)
    || data.capturedAt <= 0 || data.capturedAt > now) return { status: "unavailable" };
  const rateLimits = object(data.rateLimits);
  const short = object(rateLimits?.five_hour);
  const week = object(rateLimits?.seven_day);
  const windows = [
    windowFrom("5 horas", short?.used_percentage, short?.resets_at, now),
    windowFrom("Semanal", week?.used_percentage, week?.resets_at, now),
  ].filter((entry) => entry !== undefined);
  const plan = typeof data.subscriptionType === "string" ? claudePlans.get(data.subscriptionType) : undefined;
  return { status: "available", ...(plan ? { plan } : {}), windows, capturedAt: new Date(data.capturedAt).toISOString() };
}
