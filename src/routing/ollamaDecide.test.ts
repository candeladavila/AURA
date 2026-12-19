import { describe, expect, it, vi } from "vitest";
import type { MaskedText } from "../masking/mask-secrets";
import { createOllamaDecide, OLLAMA_URL } from "./ollamaDecide";

const prompt = "Explica qué hace <SECRET_req-1_1>" as MaskedText;
const signal = new AbortController().signal;

function reply(status: number, body: unknown) {
  return vi.fn<typeof globalThis.fetch>(async () => new Response(JSON.stringify(body), { status }));
}

const probabilities = { depuracion: 0.01, implementacion: 0.01, pruebas: 0.01, explicacion: 0.96, abstencion: 0.01 };

describe("adaptador del nivel 2 a Ollama local (HU12-T02)", () => {
  it("pregunta al servidor local de Ollama con una pregunta de elección y devuelve sus probabilidades", async () => {
    const fetch = reply(200, { model: "nimble", answers: { categoria: { type: "choice", choice: "explicacion", probabilities } } });

    const result = await createOllamaDecide({ model: "nimble", fetch })(prompt, signal);

    expect(result).toEqual(probabilities);
    expect(OLLAMA_URL).toBe("http://127.0.0.1:11434/v1/systemone");
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(OLLAMA_URL);
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBe(signal);
    const body = JSON.parse(String(init?.body)) as {
      model: string; state: string; questions: { categoria: { type: string; criteria: Record<string, string> } };
    };
    expect(body.model).toBe("nimble");
    expect(body.state).toBe(prompt);
    expect(body.questions.categoria.type).toBe("choice");
    expect(Object.keys(body.questions.categoria.criteria))
      .toEqual(["depuracion", "implementacion", "pruebas", "explicacion", "abstencion"]);
  });

  it("no usa modelos en la nube aunque se configuren", async () => {
    const fetch = reply(200, {});

    await expect(createOllamaDecide({ model: "nimble:cloud", fetch })(prompt, signal)).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["Ollama responde con un error", 404, { error: "model not found" }],
    ["la respuesta no trae probabilidades", 200, { answers: { categoria: { choice: "explicacion" } } }],
  ])("falla si %s", async (_case, status, body) => {
    await expect(createOllamaDecide({ model: "nimble", fetch: reply(status, body) })(prompt, signal)).rejects.toThrow();
  });

  it("no incluye el texto de la respuesta de Ollama en el error", async () => {
    const fetch = reply(500, { error: `fallo con ${prompt}` });

    await expect(createOllamaDecide({ model: "nimble", fetch })(prompt, signal)).rejects.not.toThrow(/SECRET/);
  });
});
