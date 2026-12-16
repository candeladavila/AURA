import { expect, it } from "vitest";
import { fromClaudeSnapshot, fromCodexAccount } from "./subscriptionUsage";

const now = Date.parse("2026-12-16T18:00:00.000Z");
const reset = Date.parse("2026-12-16T21:00:00.000Z") / 1000;

it("atribuye a Codex sus propias ventanas, permite el cero y descarta cuotas ajenas y caducadas", () => {
  const account = { account: { type: "chatgpt", planType: "plus", email: "ficticio@example.com" } };
  const primary = { usedPercent: 100, windowDurationMins: 300, resetsAt: reset };
  const secondary = { usedPercent: 17, windowDurationMins: 1440, resetsAt: reset };
  const limits = {
    rateLimits: { limitId: "otras-cuotas", primary: { ...primary, usedPercent: 99 } },
    rateLimitsByLimitId: { codex: { primary, secondary } },
  };
  expect(fromCodexAccount(account, limits, now)).toEqual({
    status: "available", plan: "Plus", windows: [
      { label: "5 horas", remaining: 0, resetsAt: "2026-12-16T21:00:00.000Z" },
      { label: "Diaria", remaining: 83, resetsAt: "2026-12-16T21:00:00.000Z" },
    ],
  });
  expect(fromCodexAccount(account, limits, reset * 1000)).toEqual({ status: "available", plan: "Plus", windows: [] });
  expect(fromCodexAccount({ account: { type: "apiKey" } }, limits, now)).toEqual({ status: "disconnected" });
});

it("lee las ventanas de Claude y excluye gasto del gateway y otros campos", () => {
  expect(fromClaudeSnapshot({
    capturedAt: now - 60_000, subscriptionType: "pro", secret: "ficticio", rateLimits: {
      five_hour: { used_percentage: 23.5, resets_at: reset },
      seven_day: { used_percentage: 101, resets_at: reset },
      spend_limit: { used_percentage: 62.8, period: "monthly", resets_at: reset },
    },
  }, now)).toEqual({
    status: "available", plan: "Pro", capturedAt: "2026-12-16T17:59:00.000Z",
    windows: [{ label: "5 horas", remaining: 76.5, resetsAt: "2026-12-16T21:00:00.000Z" }],
  });
  expect(fromClaudeSnapshot({ capturedAt: now + 60_000 }, now)).toEqual({ status: "unavailable" });
});
