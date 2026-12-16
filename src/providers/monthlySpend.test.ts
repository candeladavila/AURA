import { expect, it, vi } from "vitest";
import * as billing from "./monthlySpend";

const now = new Date("2026-12-16T15:00:00Z");
const key = "admin-key-ficticia";
const page = (results: unknown[], next?: string) =>
  Response.json({ data: [{ results }], has_more: next !== undefined, next_page: next ?? null });

it("suma todas las páginas de OpenAI en USD dentro del mes UTC", async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(page([{ amount: { value: 1.25, currency: "usd" } }], "next+page"))
    .mockResolvedValueOnce(page([{ amount: { value: 2, currency: "usd" } }]));
  expect(typeof billing.fetchMonthlySpend).toBe("function");
  await expect(billing.fetchMonthlySpend("openai", key, now, fetcher)).resolves.toEqual({
    status: "available", amount: 3.25,
  });
  const request = new URL(String(fetcher.mock.calls[0]?.[0]));
  expect(request.origin + request.pathname).toBe("https://api.openai.com/v1/organization/costs");
  expect(request.searchParams.get("start_time")).toBe(String(Date.UTC(2026, 11, 1) / 1000));
  expect(request.searchParams.get("end_time")).toBe(String(now.getTime() / 1000));
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ headers: { Authorization: "Bearer " + key }, redirect: "error" });
  expect(new URL(String(fetcher.mock.calls[1]?.[0])).searchParams.get("page")).toBe("next+page");
});

it("convierte los centavos decimales de Anthropic sin usar credenciales de chat", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(page([{ amount: "123.78912", currency: "USD" }]));
  await expect(billing.fetchMonthlySpend("anthropic", key, now, fetcher)).resolves.toEqual({
    status: "available", amount: 1.2378912,
  });
  const request = new URL(String(fetcher.mock.calls[0]?.[0]));
  expect(request.origin + request.pathname).toBe("https://api.anthropic.com/v1/organizations/cost_report");
  expect(request.searchParams.get("starting_at")).toBe("2026-12-01T00:00:00.000Z");
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ headers: { "x-api-key": key }, redirect: "error" });
});

it("interpreta los días cerrados vacíos de Anthropic como cero y un informe sin días como no disponible", async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(Response.json({ data: [], has_more: false, next_page: null }));
  await expect(billing.fetchMonthlySpend("anthropic", key, now, fetcher)).resolves.toEqual({ status: "available", amount: 0 });
  const url = new URL(String(fetcher.mock.calls[0]?.[0]));
  expect(url.searchParams.get("ending_at")).toBe("2026-12-16T00:00:00.000Z");
  await expect(billing.fetchMonthlySpend("anthropic", key, now, fetcher)).resolves.toEqual({ status: "no-data" });
});

it("evita consultar Anthropic cuando no se ha cerrado ningún tramo del mes", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 400 }));
  const firstHour = new Date("2026-12-01T00:59:59Z");
  await expect(billing.fetchMonthlySpend("anthropic", key, firstHour, fetcher, "apikey_ficticia"))
    .resolves.toEqual({ status: "no-data" });
  await expect(billing.fetchMonthlySpend("anthropic", key, new Date("2026-12-01T18:00:00Z"), fetcher))
    .resolves.toEqual({ status: "no-data" });
  expect(fetcher).not.toHaveBeenCalled();
});

it("filtra y suma el gasto de OpenAI atribuido a la clave elegida", async () => {
  const apiKeyId = "key_ficticia";
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(page([
      { api_key_id: null, amount: { value: 100, currency: "usd" } },
      { api_key_id: "key_otra", amount: { value: 50, currency: "usd" } },
      { api_key_id: apiKeyId, amount: { value: 1.25, currency: "usd" } },
    ], "siguiente"))
    .mockResolvedValueOnce(page([{ api_key_id: apiKeyId, amount: { value: 2, currency: "usd" } }]));
  await expect(billing.fetchMonthlySpend("openai", key, now, fetcher, apiKeyId)).resolves.toEqual({
    status: "available", amount: 3.25,
  });
  for (const [url] of fetcher.mock.calls) {
    const request = new URL(String(url));
    expect(request.searchParams.get("api_key_ids")).toBe(apiKeyId);
    expect(request.searchParams.get("group_by")).toBe("api_key_id");
  }
});

it("consulta Analytics de Anthropic y convierte a USD el gasto de la clave elegida", async () => {
  const apiKeyId = "apikey_ficticia";
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    data: [
      { group: { api_key_id: apiKeyId }, cost: { amount: "123.789120", currency: "USD" } },
      { group: { api_key_id: null }, cost: { amount: "300.000000", currency: "USD" } },
    ],
    has_more: false, next_page: null,
  }));
  await expect(billing.fetchMonthlySpend("anthropic", key, now, fetcher, apiKeyId)).resolves.toEqual({
    status: "available", amount: 1.2378912,
  });
  const [url, options] = fetcher.mock.calls[0]!;
  const request = new URL(String(url));
  expect(request.origin + request.pathname).toBe("https://api.anthropic.com/v1/organizations/analytics/cost");
  expect(request.searchParams.get("api_key_ids[]")).toBe(apiKeyId);
  expect(request.searchParams.get("group_by[]")).toBe("api_key_id");
  expect(options?.headers).toMatchObject({
    "x-api-key": key, "anthropic-beta": "analytics-usage-cost-2026-08-24",
  });
});

it("distingue la ausencia de cargos atribuidos del gasto cero publicado para la clave", async () => {
  const apiKeyId = "key_ficticia";
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(page([{ api_key_id: null, amount: { value: 100, currency: "usd" } }]))
    .mockResolvedValueOnce(page([{ api_key_id: apiKeyId, amount: { value: 0, currency: "usd" } }]));
  await expect(billing.fetchMonthlySpend("openai", key, now, fetcher, apiKeyId)).resolves.toEqual({ status: "no-data" });
  await expect(billing.fetchMonthlySpend("openai", key, now, fetcher, apiKeyId)).resolves.toEqual({ status: "available", amount: 0 });
});

it.each([
  [new Response(null, { status: 403 }), "permission"],
  [new Response(null, { status: 429 }), "error"],
  [page([]), "no-data"],
  [page([{ amount: { value: 5, currency: "eur" } }]), "error"],
] as const)("diferencia un resultado no disponible (%s)", async (response, status) => {
  await expect(billing.fetchMonthlySpend("openai", key, now, async () => response)).resolves.toEqual({ status });
});
