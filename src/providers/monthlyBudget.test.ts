import { expect, it, vi } from "vitest";
import * as billing from "./monthlyBudget";

function setup() {
  const data = new Map<string, string>([["aura.apiKey.openai", "chat-ficticia"]]);
  const secrets = {
    get: async (name: string) => data.get(name),
    store: async (name: string, value: string) => { data.set(name, value); },
    delete: async (name: string) => { data.delete(name); },
  };
  const spend = vi.fn(async () => ({ status: "available", amount: 4.25 } as const));
  const now = () => new Date("2026-12-16T15:00:00Z");
  return { data, secrets, spend, now };
}

it("guarda credencial y presupuesto juntos y devuelve a la vista solo datos de gasto", async () => {
  const { data, secrets, spend, now } = setup();
  const budget = new billing.MonthlyBudget(secrets, spend, now);
  expect(await budget.read("openai")).toEqual({ status: "unconfigured" });
  expect(spend).not.toHaveBeenCalled();
  await budget.save("openai", 10, "admin-ficticia");
  await budget.save("openai", 15);
  const reopened = new billing.MonthlyBudget(secrets, spend, now);
  const result = await reopened.read("openai");
  expect(result).toEqual({ status: "available", amount: 4.25, budget: 15, month: "2026-12", scope: "organization", currency: "USD" });
  expect(JSON.stringify(result)).not.toContain("admin-ficticia");
  expect(spend).toHaveBeenCalledWith("openai", "admin-ficticia", now());
  await budget.remove("openai");
  expect(await reopened.read("openai")).toEqual({ status: "unconfigured" });
  expect(data.get("aura.apiKey.openai")).toBe("chat-ficticia");
});

it("rechaza un presupuesto inválido y no recupera la clave de chat si falta la administrativa", async () => {
  const { secrets, spend, now } = setup();
  const budget = new billing.MonthlyBudget(secrets, spend, now);
  await expect(budget.save("openai", 0, "admin-ficticia")).rejects.toThrow();
  await expect(budget.save("openai", 10)).rejects.toThrow();
  expect(await budget.read("openai")).toEqual({ status: "unconfigured" });
  expect(spend).not.toHaveBeenCalled();
});

it("lee el ámbito configurado sin exponer el identificador de la clave al panel", async () => {
  const { secrets, spend, now } = setup();
  const budget = new billing.MonthlyBudget(secrets, spend, now);
  await budget.save("openai", 10, "admin-ficticia", "key_ficticia");
  await budget.save("openai", 15);
  const reopened = new billing.MonthlyBudget(secrets, spend, now);
  expect(await reopened.read("openai")).toEqual({
    status: "available", amount: 4.25, budget: 15, month: "2026-12", scope: "api-key", currency: "USD",
  });
  expect(spend).toHaveBeenLastCalledWith("openai", "admin-ficticia", now(), "key_ficticia");
  await reopened.save("openai", 20, undefined, null);
  expect(await reopened.read("openai")).toMatchObject({ scope: "organization", budget: 20 });
  expect(spend).toHaveBeenLastCalledWith("openai", "admin-ficticia", now());
});

it("rechaza que se use una clave de chat como identificador de facturación", async () => {
  const { secrets, spend, now } = setup();
  const budget = new billing.MonthlyBudget(secrets, spend, now);
  await expect(budget.save("openai", 10, "admin-ficticia", "sk-ficticia")).rejects.toThrow("identificador");
  expect(await budget.read("openai")).toEqual({ status: "unconfigured" });
  expect(spend).not.toHaveBeenCalled();
});

it("indica el último día UTC cerrado para el gasto de organización de Anthropic", async () => {
  const { secrets, spend, now } = setup();
  const budget = new billing.MonthlyBudget(secrets, spend, now);
  await budget.save("anthropic", 10, "admin-ficticia");
  expect(await budget.read("anthropic")).toMatchObject({ scope: "organization", through: "2026-12-15" });
  await budget.save("anthropic", 10, "admin-ficticia", "apikey_ficticia");
  expect(await budget.read("anthropic")).not.toHaveProperty("through");
});
