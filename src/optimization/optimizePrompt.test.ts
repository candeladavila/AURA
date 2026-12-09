import { describe, expect, it } from "vitest";
import type { ModelPair } from "../chat/pairChooser";
import type { MaskedText } from "../masking/mask-secrets";
import { optimizePrompt, type CounterFor, type TokenCounter } from "./optimizePrompt";

const pair: ModelPair = { providerId: "openai", model: "gpt-4.1" };

/** Contador de prueba: un token por carácter. */
const byCharacter: TokenCounter = { id: "prueba-caracteres", estimate: true, count: async (text) => text.length };
const counterFor: CounterFor = () => byCharacter;

const masked = (text: string) => text as MaskedText;

describe("optimizePrompt (HU05-T03)", () => {
  it("devuelve sin cambios un prompt vacío", async () => {
    const prompt = masked("");

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "empty",
    });
  });

  it("devuelve sin cambios un prompt al que no se le puede aplicar ninguna regla", async () => {
    const prompt = masked("Explica este error.\n\nPropón una solución.");

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "no_opportunity",
    });
  });

  it("reduce a una línea vacía varias líneas vacías seguidas entre párrafos de prosa", async () => {
    const prompt = masked("Explica este error.\n\n\n\nPropón una solución.");
    const optimized = "Explica este error.\n\nPropón una solución.";

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "optimized", original: prompt, optimized,
      tokens: { before: prompt.length, after: optimized.length, counterId: "prueba-caracteres", estimate: true },
    });
  });

  it("elimina los espacios y tabuladores al final de una línea de prosa", async () => {
    const prompt = masked("Explica este error. \t\n\nPropón una solución.  ");

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe("Explica este error.\n\nPropón una solución.");
  });

  it("conserva los espacios finales que marcan un salto de línea de Markdown", async () => {
    const prompt = masked("Primera línea  \nSegunda línea\n\n\nFin.");

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe("Primera línea  \nSegunda línea\n\nFin.");
  });

  it.each([
    ["un bloque de código con ```", "```js\nconst a = 1;  \n\n\n\nconst b = 2;\n```"],
    ["un bloque de código con ~~~", "~~~\nlínea  \n\n\notra\n~~~"],
    ["código en línea", "Ejecuta `npm  test`.  \n\n\nY `npm run check`."],
    ["una lista", "- uno  \n\n\n- dos"],
    ["una lista numerada", "1. uno  \n\n\n2. dos"],
    ["una tabla", "| a | b |  \n\n\n| c | d |"],
    ["una cita", "> cita  \n\n\n> otra"],
    ["un título", "# Título  \n\n\nTexto"],
    ["texto indentado", "    código  \n\n\n    más"],
    ["JSON", "{\n  \"a\": 1  \n}\n\n\n[1, 2]"],
    ["un bloque de YAML", "clave: |\n  línea  \n\n\n  otra"],
  ])("no modifica %s y optimiza el resto del prompt", async (_zone, protectedText) => {
    const prompt = masked(`Explica esto.  \n\n\nPropón algo.\n\n${protectedText}`);

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe(`Explica esto.\n\nPropón algo.\n\n${protectedText}`);
  });

  it("devuelve sin cambios todo el prompt si un bloque de código no se cierra", async () => {
    const prompt = masked("Explica esto.  \n\n\nRevisa:\n\n```js\nconst a = 1;  \n\n\nconst b = 2;");

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "unsafe",
    });
  });

  it("devuelve sin cambios todo el prompt si un bloque de código no se cierra y las líneas acaban en CRLF (#120)", async () => {
    const prompt = masked(["Explica el bloque.", "", "~~~text", "contenido  "].join("\r\n"));

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "unsafe",
    });
  });

  it.each([
    ["una lista JSON con valores sin comillas", "[\n1,  \n\n\n2\n]"],
    ["un objeto JSON con una lista anidada", "{\n\"retries\": 3,\n\"tags\": [\nalpha  \n\n\nbeta\n]\n}"],
    ["un JSON que empieza al final de una línea de texto", "Mi JSON es {\n\"a\":\ntrue  \n\n\n}"],
    ["llaves dentro de cadenas JSON", "{\n\"texto\": \"} ]\",\n\"n\":\n1  \n\n\n}"],
  ])("conserva íntegro %s en varias líneas y optimiza el resto del prompt", async (_case, json) => {
    const prompt = masked(`Explica esto.  \n\n\nPropón algo.\n\n${json}`);

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe(`Explica esto.\n\nPropón algo.\n\n${json}`);
  });

  it("devuelve sin cambios todo el prompt si un JSON no se cierra", async () => {
    const prompt = masked("Explica esto.  \n\n\nRevisa:\n\n{\n\"a\":\n1  \n\n\n");

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "unsafe",
    });
  });

  it.each([
    ["un bloque <pre>", "<pre>\nprimera linea  \n\n\nsegunda linea\n</pre>"],
    ["un bloque <script> con sangría", "   <script>\nconst a = 1;  \n\n\n</script>"],
    ["un comentario HTML", "<!--\nnota  \n\n\nfin -->"],
    ["una instrucción de procesamiento", "<?php\necho 1;  \n\n\n?>"],
    ["una declaración", "<!DOCTYPE html>\ntexto  \n\n\nmás"],
    ["una sección CDATA", "<![CDATA[\ndato  \n\n\n]]>"],
    ["una etiqueta de bloque", "<div>\ntexto  \n\n\nmás\n</div>"],
    ["una etiqueta de cierre", "</section>\ntexto  \n\n\nmás"],
    ["otra etiqueta completa sola en su línea", "<mi-componente class=\"a\">\ntexto  \n\n\nmás"],
  ])("devuelve sin cambios todo el prompt si contiene %s", async (_case, html) => {
    const prompt = masked(`Explica esto.  \n\n\nRevisa:\n\n${html}`);

    expect(await optimizePrompt({ prompt, pair }, counterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "unsafe",
    });
  });

  it("sigue optimizando la prosa que empieza por un marcador de secreto", async () => {
    const prompt = masked("<SECRET_1> es la clave.  \n\n\nNo la compartas.");

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe("<SECRET_1> es la clave.\n\nNo la compartas.");
  });

  it.each<[string, CounterFor]>([
    ["no hay contador para la pareja", () => undefined],
    ["el contador falla", () => ({ ...byCharacter, count: async () => { throw new Error("fallo del contador"); } })],
  ])("devuelve el prompt sin cambios si %s", async (_case, failingCounterFor) => {
    const prompt = masked("Explica este error.\n\n\n\nPropón una solución.");

    expect(await optimizePrompt({ prompt, pair }, failingCounterFor)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "no_counter",
    });
  });

  it("devuelve el prompt sin cambios, con la medida, si el candidato no tiene menos tokens", async () => {
    const prompt = masked("Explica este error.\n\n\n\nPropón una solución.");
    const sameTokens: TokenCounter = { id: "prueba-fija", estimate: false, count: async () => 7 };

    expect(await optimizePrompt({ prompt, pair }, () => sameTokens)).toEqual({
      status: "unchanged", original: prompt, optimized: prompt, reason: "no_reduction",
      tokens: { before: 7, after: 7, counterId: "prueba-fija", estimate: false },
    });
  });

  it("devuelve el original con status failed, sin rechazar la promesa, si falla algo distinto del contador", async () => {
    const prompt = masked("Explica este error.\n\n\n\nPropón una solución.");
    const brokenCounterFor: CounterFor = () => { throw new Error("fallo interno"); };

    expect(await optimizePrompt({ prompt, pair }, brokenCounterFor)).toEqual({
      status: "failed", original: prompt, optimized: prompt,
    });
  });

  it.each([
    ["con sangría de hasta tres espacios", "  ~~~text\nprimera linea  \n\n\nsegunda linea  \n  ~~~"],
    ["de cuatro acentos con una valla más corta dentro", "````md\n```\ntexto  \n\n\nmás\n```\n````"],
    ["cuya valla interior lleva texto detrás", "```\ncódigo  \n```js\n\n\nmás\n```"],
  ])("conserva íntegro un bloque de código delimitado %s (CommonMark)", async (_case, block) => {
    const prompt = masked(`Explica esto.  \n\n\nPropón algo.\n\n${block}`);

    const result = await optimizePrompt({ prompt, pair }, counterFor);

    expect(result.optimized).toBe(`Explica esto.\n\nPropón algo.\n\n${block}`);
  });
});
