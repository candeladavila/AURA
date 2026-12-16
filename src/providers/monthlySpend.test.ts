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

it.each([
  [new Response(null, { status: 403 }), "permission"],
  [new Response(null, { status: 429 }), "error"],
  [page([]), "no-data"],
  [page([{ amount: { value: 5, currency: "eur" } }]), "error"],
] as const)("diferencia un resultado no disponible (%s)", async (response, status) => {
  await expect(billing.fetchMonthlySpend("openai", key, now, async () => response)).resolves.toEqual({ status });
});
