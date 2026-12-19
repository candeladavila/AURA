import { expect, it, vi } from "vitest";
import { MonthlyBudget } from "../monthlyBudget";
import { configureMonthlyBudget } from "./monthlyBudgetFlow";

it("mantiene abiertos los diálogos de facturación al cambiar de ventana", async () => {
  const saved = new Map<string, string>();
  const billing = new MonthlyBudget({
    get: async (name) => saved.get(name),
    store: async (name, value) => { saved.set(name, value); },
    delete: async (name) => { saved.delete(name); },
  });
  const ui = {
    showQuickPick: vi.fn().mockResolvedValue("Una API key"),
    showInputBox: vi.fn().mockResolvedValueOnce("key_ficticia").mockResolvedValueOnce("15").mockResolvedValueOnce("admin-ficticia"),
    showWarningMessage: vi.fn(),
  };
  await expect(configureMonthlyBudget(ui as never, billing, "openai")).resolves.toBe(true);
  expect(ui.showQuickPick).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ ignoreFocusOut: true }));
  expect(ui.showInputBox).toHaveBeenCalledTimes(3);
  for (const [options] of ui.showInputBox.mock.calls) {
    expect(options).toMatchObject({ ignoreFocusOut: true });
  }
});

it("un formulario abierto no recupera las credenciales de un proveedor eliminado mientras estaba abierto", async () => {
  const saved = new Map<string, string>();
  const billing = new MonthlyBudget({
    get: async (name) => saved.get(name),
    store: async (name, value) => { saved.set(name, value); },
    delete: async (name) => { saved.delete(name); },
  });
  const ui = {
    showQuickPick: vi.fn().mockResolvedValue("Organización"),
    showInputBox: vi.fn().mockResolvedValueOnce("15").mockImplementationOnce(async () => {
      await billing.remove("openai");
      return "admin-ficticia";
    }),
    showWarningMessage: vi.fn(),
  };
  await expect(configureMonthlyBudget(ui as never, billing, "openai")).resolves.toBe(false);
  expect(saved.size).toBe(0);
});
