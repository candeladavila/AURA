import type { Window } from "happy-dom" with { "resolution-mode": "import" };
import { afterEach, describe, expect, it } from "vitest";
import { conversationHtml } from "./conversationHtml";

// HU12-T02: el modo Auto en la webview (diseño de HU07, «Modo automático»).

let window: Window | undefined;

/** Lo que leen las pruebas de cada elemento; el proyecto no carga los tipos del DOM. */
interface Field { value: string; disabled: boolean; checked: boolean; textContent: string | null; dispatchEvent(event: unknown): boolean }

afterEach(async () => {
  await window?.happyDOM.close();
  window = undefined;
});

async function load() {
  const { Window } = await import("happy-dom");
  const page = new Window();
  window = page;
  const parsed = new page.DOMParser().parseFromString(conversationHtml("nonce-de-prueba"), "text/html");
  const script = parsed.querySelector("script")?.textContent ?? "";
  parsed.querySelectorAll("script").forEach((element) => element.remove());
  page.document.head.innerHTML = parsed.head.innerHTML;
  page.document.body.innerHTML = parsed.body.innerHTML;
  const posted: unknown[] = [];
  new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage: (message: unknown) => posted.push(message) }));
  const byId = <T>(id: string) => page.document.getElementById(id) as unknown as T;
  const autoRadio = page.document.querySelector('input[name="mode"][value="auto"]') as unknown as Field;
  const manualRadio = page.document.querySelector('input[name="mode"][value="manual"]') as unknown as Field;
  return {
    posted,
    autoRadio,
    manualRadio,
    model: byId<Field>("model"),
    hint: byId<Field>("auto-reason"),
    messages: () => [...page.document.getElementById("messages")?.children ?? []].map((element) => [element.className, element.textContent]),
    receive: (data: unknown) => { page.dispatchEvent(new page.MessageEvent("message", { data })); },
    choose: (radio: Field) => { radio.checked = true; radio.dispatchEvent(new page.Event("change", { bubbles: true })); },
    submit: (text: string) => {
      byId<Field>("prompt").value = text;
      byId<Field>("form").dispatchEvent(new page.Event("submit", { cancelable: true }));
    },
  };
}

const pairs = [{ providerId: "openai", providerName: "OpenAI", model: "gpt-4.1", available: true }];
const selection = (auto: unknown) => ({ type: "selection", pairs, selected: { providerId: "openai", model: "gpt-4.1" }, auto });

describe("modo Auto en la webview (HU12-T02)", () => {
  it("activa la opción Auto cuando la extensión la ofrece", async () => {
    const page = await load();
    page.receive(selection({ enabled: true }));

    expect(page.autoRadio.disabled).toBe(false);
    expect(page.hint.textContent).toBe("");
  });

  it("mantiene la opción Auto desactivada, con su motivo, si la extensión no la ofrece", async () => {
    const page = await load();
    page.receive(selection({ enabled: false, reason: "Disponible próximamente" }));

    expect(page.autoRadio.disabled).toBe(true);
    expect(page.hint.textContent).toBe("Disponible próximamente");
  });

  it("en modo Auto desactiva la lista, indica que elige AURA y envía con el modo y la pareja manual de respaldo", async () => {
    const page = await load();
    page.receive(selection({ enabled: true }));

    page.choose(page.autoRadio);

    expect(page.model.disabled).toBe(true);
    expect(page.hint.textContent).toBe("Lo elige AURA. Si no decide, usa el modelo elegido.");
    page.submit("Hola");
    expect(page.posted.at(-1)).toEqual({ type: "send", text: "Hola", providerId: "openai", model: "gpt-4.1", mode: "auto" });
  });

  it("al volver a Manual reactiva la lista y envía sin modo", async () => {
    const page = await load();
    page.receive(selection({ enabled: true }));
    page.choose(page.autoRadio);

    page.choose(page.manualRadio);

    expect(page.model.disabled).toBe(false);
    expect(page.hint.textContent).toBe("");
    page.submit("Hola");
    expect(page.posted.at(-1)).toEqual({ type: "send", text: "Hola", providerId: "openai", model: "gpt-4.1" });
  });

  it("indica antes de la respuesta a qué pareja se envió y qué nivel decidió", async () => {
    const page = await load();
    page.receive({ type: "reply", text: "Respuesta", routed: { providerName: "Groq", model: "openai/gpt-oss-20b", level: 0 } });

    expect(page.messages()).toEqual([
      ["routing", "Enviado a Groq · openai/gpt-oss-20b (decidió el nivel 0)."],
      ["assistant", "Respuesta"],
    ]);
  });

  it("indica que se usó el modelo elegido si ningún nivel decidió", async () => {
    const page = await load();
    page.receive({ type: "reply", text: "Respuesta", routed: { providerName: "OpenAI", model: "gpt-4.1" } });

    expect(page.messages()[0]).toEqual(["routing", "Enviado a OpenAI · gpt-4.1 (ningún nivel decidió; se usó el modelo elegido)."]);
  });
});
