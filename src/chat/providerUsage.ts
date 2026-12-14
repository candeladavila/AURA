/** RF-16 solo entrega al chat una categoría, sin metadatos ni texto del proveedor. */
export type ProviderUsageNotice =
  | "near-limit" | "rate-limited" | "spend-limit" | "insufficient-balance" | "low-balance"
  | "billing-error" | "unknown-limit" | "unknown" | "gemini-limit" | "gemini-unknown";

const requestAndTokenHeaders = [
  ["x-ratelimit-limit-requests", "x-ratelimit-remaining-requests"],
  ["x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens"],
] as const;
type RateHeaderPairs = readonly (readonly [limit: string, remaining: string])[];
const rateHeaders: ReadonlyMap<string, RateHeaderPairs> = new Map<string, RateHeaderPairs>([
  ["openai", [...requestAndTokenHeaders, ["x-ratelimit-limit-project-tokens", "x-ratelimit-remaining-project-tokens"]]],
  ["anthropic", ["requests", "tokens", "input-tokens", "output-tokens"].map((kind) =>
    [`anthropic-ratelimit-${kind}-limit`, `anthropic-ratelimit-${kind}-remaining`] as const)],
  ["groq", requestAndTokenHeaders],
]);
const nearLimitFraction = 0.1;
const lowDeepSeekBalance = 1;
const metadataTimeoutMs = 1_000;
const maxMetadataBytes = 16_384;
const deepSeekBalanceUrl = new URL("https://api.deepseek.com/user/balance");

function integer(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function readRateHeaders(
  headers: Headers,
  names: RateHeaderPairs,
): "near-limit" | "unknown" | undefined {
  let observed = false;
  for (const [limitName, remainingName] of names) {
    const limit = integer(headers.get(limitName));
    const remaining = integer(headers.get(remainingName));
    if (limit === undefined || limit === 0 || remaining === undefined || remaining > limit) continue;
    observed = true;
    if (remaining / limit <= nearLimitFraction) return "near-limit";
  }
  return observed ? undefined : "unknown";
}

async function readSmallJson(response: Response, signal: AbortSignal): Promise<unknown> {
  const reader = response.body?.getReader();
  if (reader === undefined) return undefined;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
      bytes += value.byteLength;
      if (bytes > maxMetadataBytes) return undefined;
      chunks.push(value);
    }
    return undefined;
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
  }
}

/** Un fallo o una espera de metadatos no cambia el resultado del envío. */
async function readMetadata<T>(read: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => { controller.abort(); resolve(undefined); }, metadataTimeoutMs);
  });
  try {
    return await Promise.race([read(controller.signal), timeout]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function fields(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

async function readErrorNotice(providerId: string, response: Response): Promise<ProviderUsageNotice | undefined> {
  const { status } = response;
  if (providerId === "deepseek" && status === 402) return "insufficient-balance";
  if ((providerId === "anthropic" || providerId === "gemini") && status === 402) return "billing-error";
  if (providerId === "gemini" && status === 429) return "gemini-limit";
  if ((providerId === "groq" || providerId === "deepseek") && status === 429) return "rate-limited";

  const ambiguous429 = (providerId === "openai" || providerId === "anthropic") && status === 429;
  if (!ambiguous429 && !(providerId === "groq" && status === 400)) return undefined;
  const payload = await readMetadata((signal) => readSmallJson(response, signal));
  const error = fields(fields(payload).error);
  if (providerId === "groq") return error.code === "blocked_api_access" ? "spend-limit" : undefined;
  if (providerId === "anthropic") {
    if (fields(error.details).error_code === "enforced_spend_limit_reached") return "spend-limit";
    const retryAfter = integer(response.headers.get("retry-after"));
    return retryAfter !== undefined ? "rate-limited" : "unknown-limit";
  }
  switch (error.code) {
    case "credit_balance_exhausted": return "insufficient-balance";
    case "project_spend_limit_exceeded":
    case "organization_spend_limit_exceeded": return "spend-limit";
    case "rate_limit_exceeded":
    case "slow_down": return "rate-limited";
    default: return "unknown-limit";
  }
}

async function readDeepSeekBalance(endpoint: URL, apiKey: string): Promise<ProviderUsageNotice | undefined> {
  if (endpoint.origin !== deepSeekBalanceUrl.origin) return "unknown";
  const payload = await readMetadata(async (signal) => {
    const response = await fetch(deepSeekBalanceUrl, {
      method: "GET", headers: { Authorization: `Bearer ${apiKey}` }, redirect: "error", signal,
    });
    if (response.ok) return readSmallJson(response, signal);
    void response.body?.cancel().catch(() => undefined);
    return undefined;
  });
  const { is_available, balance_infos } = fields(payload);
  if (is_available === false) return "insufficient-balance";
  if (is_available !== true || !Array.isArray(balance_infos) || balance_infos.length === 0) return "unknown";
  let low = true;
  for (const entry of balance_infos) {
    const { currency, total_balance } = fields(entry);
    if ((currency !== "USD" && currency !== "CNY") || typeof total_balance !== "string"
      || !/^\d+(?:\.\d+)?$/.test(total_balance)) return "unknown";
    const amount = Number(total_balance);
    if (!Number.isFinite(amount)) return "unknown";
    if (amount > lowDeepSeekBalance) low = false;
  }
  return low ? "low-balance" : undefined;
}

export async function readProviderUsage(
  providerId: string, endpoint: URL, response: Response, apiKey: string,
): Promise<ProviderUsageNotice | undefined> {
  try {
    if (!response.ok) return await readErrorNotice(providerId, response);
    if (providerId === "gemini") return "gemini-unknown";
    if (providerId === "deepseek") return await readDeepSeekBalance(endpoint, apiKey);
    const names = rateHeaders.get(providerId);
    return names === undefined ? undefined : readRateHeaders(response.headers, names);
  } catch {
    return response.ok ? "unknown" : response.status === 429 ? "unknown-limit" : undefined;
  }
}
