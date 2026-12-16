export type SpendProvider = "openai" | "anthropic";
export type SpendResult =
  | { status: "available"; amount: number }
  | { status: "permission" | "no-data" | "error" };

export function supportsMonthlySpend(id: string): id is SpendProvider {
  return id === "openai" || id === "anthropic";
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

/** Consulta los costes publicados, incluidos ajustes, con una credencial propia del proveedor. */
export async function fetchMonthlySpend(
  provider: SpendProvider, adminKey: string, now: Date, fetcher: typeof fetch = fetch,
): Promise<SpendResult> {
  const openai = provider === "openai";
  const url = new URL(openai
    ? "https://api.openai.com/v1/organization/costs"
    : "https://api.anthropic.com/v1/organizations/cost_report");
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  if (now.getTime() <= start.getTime()) return { status: "no-data" };
  if (openai) {
    url.searchParams.set("start_time", String(start.getTime() / 1000));
    const end = Math.floor(now.getTime() / 1000);
    if (end <= start.getTime() / 1000) return { status: "no-data" };
    url.searchParams.set("end_time", String(end));
  } else {
    url.searchParams.set("starting_at", start.toISOString());
    url.searchParams.set("ending_at", now.toISOString());
  }
  // El informe tiene como máximo un mes de días. Limitamos también la duración total de la consulta.
  const signal = AbortSignal.timeout(15_000);
  const headers: Record<string, string> = openai
    ? { Authorization: `Bearer ${adminKey}` }
    : { "x-api-key": adminKey, "anthropic-version": "2026-10-21" };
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
      for (const bucket of page.data) {
        const results = record(bucket)?.results;
        if (!Array.isArray(results)) return { status: "error" };
        for (const row of results) {
          const value = readAmount(provider, row);
          if (value === undefined) return { status: "error" };
          total += value;
          found = true;
        }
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
