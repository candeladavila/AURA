export type SpendProvider = "openai" | "anthropic";
export type SpendResult =
  | { status: "available"; amount: number }
  | { status: "permission" | "no-data" | "error" };

export function supportsMonthlySpend(id: string): id is SpendProvider {
  return id === "openai" || id === "anthropic";
}

export function validBillingKeyId(provider: SpendProvider, id: unknown): id is string {
  const pattern = provider === "openai" ? /^key[_-][a-zA-Z0-9_-]+$/ : /^apikey_[a-zA-Z0-9_-]+$/;
  return typeof id === "string" && id.length <= 256 && pattern.test(id);
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function readAmount(provider: SpendProvider, value: unknown): number | undefined {
  const row = record(value);
  if (provider === "openai") {
    const amount = record(row?.amount);
    if (amount?.currency === "usd" && typeof amount.value === "number" && Number.isFinite(amount.value)) {
      return amount.value;
    }
  } else if (row?.currency === "USD" && typeof row.amount === "string" && /^-?\d+(?:\.\d+)?$/.test(row.amount)) {
    const cents = Number(row.amount);
    if (Number.isFinite(cents)) return cents;
  }
  return undefined;
}

function costRows(data: unknown[], analytics: boolean): unknown[] | undefined {
  if (analytics) return data;
  const rows: unknown[] = [];
  for (const bucket of data) {
    const results = record(bucket)?.results;
    if (!Array.isArray(results)) return undefined;
    for (const row of results) rows.push(row);
  }
  return rows;
}

/** Consulta los costes publicados, incluidos ajustes, con una credencial propia del proveedor. */
export async function fetchMonthlySpend(
  provider: SpendProvider, adminKey: string, now: Date, fetcher: typeof fetch = fetch,
  apiKeyId?: string,
): Promise<SpendResult> {
  if (apiKeyId !== undefined && !validBillingKeyId(provider, apiKeyId)) return { status: "error" };
  const openai = provider === "openai";
  const analytics = !openai && apiKeyId !== undefined;
  const url = openai
    ? new URL("https://api.openai.com/v1/organization/costs")
    : new URL(analytics ? "/v1/organizations/analytics/cost" : "/v1/organizations/cost_report", "https://api.anthropic.com");
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  if (now.getTime() <= start.getTime()) return { status: "no-data" };
  if (openai) {
    url.searchParams.set("start_time", String(start.getTime() / 1000));
    const end = Math.floor(now.getTime() / 1000);
    if (end <= start.getTime() / 1000) return { status: "no-data" };
    url.searchParams.set("end_time", String(end));
  } else {
    const end = new Date(now);
    if (analytics) end.setUTCMinutes(0, 0, 0);
    else end.setUTCHours(0, 0, 0, 0);
    if (end <= start) return { status: "no-data" };
    url.searchParams.set("starting_at", start.toISOString());
    url.searchParams.set("ending_at", end.toISOString());
  }
  if (apiKeyId !== undefined) {
    url.searchParams.set(openai ? "api_key_ids" : "api_key_ids[]", apiKeyId);
    url.searchParams.set(openai ? "group_by" : "group_by[]", "api_key_id");
  }
  // El informe tiene como máximo un mes de días. Limitamos también la duración total de la consulta.
  const signal = AbortSignal.timeout(15_000);
  const headers: Record<string, string> = openai
    ? { Authorization: `Bearer ${adminKey}` }
    : { "x-api-key": adminKey, "anthropic-version": "2026-10-21" };
  if (analytics) headers["anthropic-beta"] = "analytics-usage-cost-2026-08-24";
  let total = 0;
  let found = false;
  const seenPages = new Set<string>();
  try {
    for (let pageIndex = 0; pageIndex < 32; pageIndex++) {
      const response = await fetcher(url.toString(), { headers, redirect: "error", signal });
      if (response.status === 401 || response.status === 403) return { status: "permission" };
      if (!response.ok) return { status: "error" };
      const page = record(await response.json());
      if (!Array.isArray(page?.data) || typeof page.has_more !== "boolean") return { status: "error" };
      const rows = costRows(page.data, analytics);
      if (!rows) return { status: "error" };
      // El informe diario de Anthropic publica también días cerrados sin cargos.
      if (!openai && !analytics && page.data.length > 0) found = true;
      for (const result of rows) {
        const row = record(result);
        const dimensions = analytics ? record(row?.group) : row;
        if (apiKeyId !== undefined && dimensions?.api_key_id !== apiKeyId) continue;
        const value = readAmount(provider, analytics ? row?.cost : row);
        if (value === undefined) return { status: "error" };
        total += value;
        found = true;
      }
      if (!page.has_more) {
        if (!Number.isFinite(total)) return { status: "error" };
        return found ? { status: "available", amount: openai ? total : total / 100 } : { status: "no-data" };
      }
      const next = page.next_page;
      if (typeof next !== "string" || !next || seenPages.has(next)) return { status: "error" };
      seenPages.add(next);
      url.searchParams.set("page", next);
    }
  } catch {
    // Los errores, URLs de paginación y cuerpos remotos no salen del adaptador.
  }
  return { status: "error" };
}
