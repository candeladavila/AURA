import { formatWithOptions } from "node:util";
import { expect, it, vi } from "vitest";
import { maskSecrets } from "./mask-secrets";
import { dataset } from "./synthetic-prompts.fixture";

const logMethods = ["log", "info", "warn", "error", "debug"] as const;

it.each(dataset)("enmascara el prompt etiquetado: $id", ({ input, expected, secretValues }) => {
  const spies = logMethods.map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  try {
    const masked = maskSecrets(input);
    const logs = spies.flatMap((spy) => spy.mock.calls.map((args) =>
      formatWithOptions({ depth: null, maxStringLength: null, maxArrayLength: null }, ...args),
    )).join("\n");

    for (const [index, value] of secretValues.entries()) {
      const label = `Valor etiquetado ${index + 1}`;
      expect(masked.includes(value), `${label} presente en la salida`).toBe(false);
      const escaped = JSON.stringify(value).slice(1, -1);
      expect(logs.includes(value) || logs.includes(escaped), `${label} presente en los logs`).toBe(false);
    }

    expect(masked).toBe(expected);
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
});
