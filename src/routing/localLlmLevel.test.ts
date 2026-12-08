import { afterEach, describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { createLocalLlmLevel, LOCAL_TIMEOUT_MS, MIN_LOCAL_SCORE, type LocalDecide } from "./localLlmLevel";

const prompt = "Explica qué hace <SECRET_req-1_1>" as MaskedText;
const answering = (probabilities: Record<string, number>): LocalDecide => async () => probabilities;

afterEach(() => { vi.useRealTimers(); });

describe("nivel 2: LLM local (HU12-T02)", () => {
  it("usa el umbral provisional de 0,95 y un tiempo límite", () => {
    expect(MIN_LOCAL_SCORE).toBe(0.95);
    expect(LOCAL_TIMEOUT_MS).toBeGreaterThan(0);
  });

  it("decide la categoría más probable si llega al umbral", async () => {
    const level = createLocalLlmLevel({ decide: answering({ explicacion: 0.97, depuracion: 0.02, abstencion: 0.01 }) });

    expect(await level(prompt)).toBe("explicacion");
  });

  it("pasa al LLM el prompt enmascarado tal cual", async () => {
    const decide = vi.fn<LocalDecide>(async () => ({ explicacion: 0.99 }));

    await createLocalLlmLevel({ decide })(prompt);

    expect(decide).toHaveBeenCalledWith(prompt, expect.any(AbortSignal));
  });

  it.each([
    ["la categoría más probable no llega al umbral", { explicacion: 0.9, depuracion: 0.1 }],
    ["gana la opción de abstención", { abstencion: 0.97, explicacion: 0.03 }],
    ["dos opciones empatan", { explicacion: 0.96, pruebas: 0.96 }],
    ["gana una opción que no es una categoría", { otra: 0.99 }],
    ["una puntuación no es un número válido", { explicacion: 0.97, pruebas: Number.NaN }],
    ["una puntuación está fuera de 0 a 1", { explicacion: 1.5 }],
    ["no hay puntuaciones", {}],
  ])("se abstiene si %s", async (_case, probabilities) => {
    expect(await createLocalLlmLevel({ decide: answering(probabilities) })(prompt)).toBeUndefined();
  });

  it("se abstiene si el LLM local no está disponible", async () => {
    const decide: LocalDecide = async () => { throw new Error("ECONNREFUSED"); };

    expect(await createLocalLlmLevel({ decide })(prompt)).toBeUndefined();
  });

  it("se abstiene y cancela la petición si el LLM local tarda más que el tiempo límite", async () => {
    vi.useFakeTimers();
    let aborted = false;
    const decide: LocalDecide = (_prompt, signal) => new Promise(() => {
      signal.addEventListener("abort", () => { aborted = true; });
    });

    const result = createLocalLlmLevel({ decide, timeoutMs: 100 })(prompt);
    await vi.advanceTimersByTimeAsync(100);

    expect(await result).toBeUndefined();
    expect(aborted).toBe(true);
  });
});
