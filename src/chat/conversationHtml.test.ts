import type {
  HTMLButtonElement, HTMLElement, HTMLInputElement, HTMLOptionElement, HTMLSelectElement, HTMLTextAreaElement, Window,
} from "happy-dom" with { "resolution-mode": "import" };
import { afterEach, describe, expect, it } from "vitest";
import { conversationHtml } from "./conversationHtml";

const auto = { enabled: false, reason: "Disponible próximamente" };
const openai = { providerId: "openai", providerName: "OpenAI", model: "gpt-4.1", available: true };
const openaiMini = { providerId: "openai", providerName: "OpenAI", model: "gpt-4.1-mini", available: true };
const anthropic = {
  providerId: "anthropic", providerName: "Anthropic", model: "claude-sonnet-5", available: false,
  reason: "clave inválida, revísala en Proveedores",
};

let window: Window | undefined;

afterEach(async () => {
  await window?.happyDOM.close();
  window = undefined;
});

/** Carga la página de la conversación y ejecuta su script con una API de VS Code simulada. */
async function load() {
  const { Window } = await import("happy-dom");
  window = new Window();
  const page = window;
  const html = conversationHtml("nonce-de-prueba");
  const parsed = new page.DOMParser().parseFromString(html, "text/html");
  const script = parsed.querySelector("script")?.textContent ?? "";
  parsed.querySelectorAll("script").forEach((element) => element.remove());
  page.document.head.innerHTML = parsed.head.innerHTML;
  page.document.body.innerHTML = parsed.body.innerHTML;
  const posted: unknown[] = [];
  new Function("window", "document", "acquireVsCodeApi", script)(
    page, page.document, () => ({ postMessage: (message: unknown) => { posted.push(message); } }),
  );
  const element = <T>(id: string) => {
    const found = page.document.getElementById(id);
    if (!found) throw new Error(`Falta el elemento ${id}.`);
    return found as T;
  };
  return {
    posted,
    document: page.document,
    receive(data: unknown) { page.dispatchEvent(new page.MessageEvent("message", { data })); },
    prompt: element<HTMLTextAreaElement>("prompt"),
    model: element<HTMLSelectElement>("model"),
    send: element<HTMLButtonElement>("send"),
    notice: element<HTMLElement>("notice"),
    configure: element<HTMLButtonElement>("configure"),
    retry: element<HTMLButtonElement>("retry"),
    messages: element<HTMLElement>("messages"),
    error: element<HTMLElement>("error"),
    chooseProvider(value: string) {
      const provider = element<HTMLSelectElement>("provider");
      provider.value = value;
      provider.dispatchEvent(new page.Event("change"));
    },
    keydown(init: { key: string; ctrlKey?: boolean; metaKey?: boolean }) {
      element<HTMLTextAreaElement>("prompt").dispatchEvent(
        new page.KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true }),
      );
    },
    choose(value: string) {
      const model = element<HTMLSelectElement>("model");
      model.value = value;
      model.dispatchEvent(new page.Event("change"));
    },
  };
}

describe("página de la conversación", () => {
  it("muestra junto a la petición el aviso de la pareja usada y mantiene el error y su reintento", async () => {
    const view = await load();
    view.receive({ type: "providerUsage", providerName: "Gemini", model: "modelo-prueba", notice: "gemini-limit" });
    view.receive({ type: "error", message: "Error habitual" });

    const notice = view.messages.querySelector(".usage-notice");
    expect(notice?.textContent).toContain("Gemini · modelo-prueba");
    expect(notice?.textContent).toContain("Google AI Studio");
    expect(notice?.textContent).toContain("restante");
    expect(view.error.textContent).toBe("Error habitual");
    expect(view.retry.hidden).toBe(false);
  });

  it("restringe los recursos con la CSP y el nonce, y conserva el título y el reintento", () => {
    const html = conversationHtml("nonce-de-prueba");
    expect(html).toContain("default-src 'none'; style-src 'nonce-nonce-de-prueba'; script-src 'nonce-nonce-de-prueba'");
    expect(html).toContain("AURA CHAT");
    expect(html).toContain("Reintentar");
  });

  it("pide el estado inicial y muestra la lista cargando, desactivada", async () => {
    const view = await load();
    expect(view.posted).toEqual([{ type: "ready" }]);
    expect(view.model.disabled).toBe(true);
    expect(view.model.textContent).toContain("Cargando modelos…");
    expect(view.send.disabled).toBe(true);
  });

  it("ofrece el modo manual elegido y el automático desactivado con su motivo", async () => {
    const view = await load();
    const manual = view.document.querySelector<HTMLInputElement>("input[name='mode'][value='manual']");
    const automatic = view.document.querySelector<HTMLInputElement>("input[name='mode'][value='auto']");
    expect(manual?.checked).toBe(true);
    expect(automatic?.disabled).toBe(true);
    expect(view.document.body.textContent).toContain("Disponible próximamente");
    expect(view.document.querySelector("[role='radiogroup']")?.getAttribute("aria-label")).toBe("Modo");
  });

  it("muestra solo los modelos del proveedor elegido y avisa si otro proveedor no está disponible", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai, openaiMini, anthropic], selected: { providerId: "openai", model: "gpt-4.1-mini" }, auto });

    const groups = [...view.model.querySelectorAll("optgroup")].map((group) => group.getAttribute("label"));
    expect(groups).toEqual(["OpenAI"]);
    expect(view.document.querySelector("label[for='model']")?.textContent).toBe("Modelo");
    const options = [...view.model.querySelectorAll("optgroup option")] as HTMLOptionElement[];
    expect(options.map((option) => [option.textContent, option.disabled])).toEqual([
      ["gpt-4.1", false],
      ["gpt-4.1-mini", false],
    ]);
    expect(view.model.disabled).toBe(false);
    expect(view.model.selectedOptions[0]?.textContent).toBe("gpt-4.1-mini");
    expect(view.send.disabled).toBe(false);
    expect(view.notice.textContent).toBe("Anthropic: clave inválida, revísala en Proveedores.");
    expect(view.configure.hidden).toBe(false);
  });

  it("explica la facturación de la pareja elegida antes del primer envío", async () => {
    const view = await load();
    const claude = { ...anthropic, available: true };
    const gemini = { providerId: "gemini", providerName: "Gemini", model: "gemini-flash", available: true };
    const groq = { providerId: "groq", providerName: "Groq", model: "groq-model", available: true };
    view.receive({ type: "selection", pairs: [openai, claude, gemini, groq], selected: openai, auto });

    const billing = view.document.getElementById("api-billing");
    expect(view.send.disabled).toBe(false);
    expect(billing?.textContent).toContain("OpenAI Platform");
    expect(billing?.textContent).toContain("ChatGPT");
    expect(billing?.textContent).not.toContain("Claude Console");

    view.chooseProvider(claude.providerId);
    expect(billing?.textContent).toContain("Claude Console");
    expect(billing?.textContent).toContain("Max, Ultra o Team");
    expect(billing?.textContent).not.toContain("OpenAI Platform");

    view.chooseProvider(gemini.providerId);
    expect(billing?.textContent).toContain("proyecto de Google Cloud");
    expect(billing?.textContent).toContain("cuota gratuita");
    expect(billing?.textContent).not.toContain("Claude Console");
    expect(view.posted).not.toContainEqual(expect.objectContaining({ type: "send" }));

    view.chooseProvider(groq.providerId);
    expect(billing?.textContent).toBe("");
  });

  it("en modo Auto avisa de cada proveedor disponible una sola vez, incluida la pareja manual de respaldo", async () => {
    const view = await load();
    const groq = { providerId: "groq", providerName: "Groq", model: "groq-model", available: true };
    const gemini = { providerId: "gemini", providerName: "Gemini", model: "gemini-flash", available: true };
    const availableAuto = { enabled: true };
    view.receive({ type: "selection", pairs: [groq, openai, openaiMini, anthropic, gemini], selected: groq, auto: availableAuto });

    const billing = view.document.getElementById("api-billing");
    const automatic = view.document.querySelector<HTMLInputElement>("input[name='mode'][value='auto']");
    automatic?.click();
    expect(billing?.querySelectorAll("p")).toHaveLength(2);
    expect(billing?.textContent).toContain("OpenAI Platform");
    expect(billing?.textContent).toContain("proyecto de Google Cloud");
    expect(billing?.textContent).not.toContain("Claude Console");
    expect(view.send.disabled).toBe(false);

    view.receive({ type: "selection", pairs: [groq], selected: groq, auto: availableAuto });
    expect(billing?.textContent).toBe("");
    expect(view.posted).not.toContainEqual(expect.objectContaining({ type: "send" }));
  });

  it("sin proveedores desactiva la lista y el envío y ofrece configurar proveedores", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [], auto });

    expect(view.model.disabled).toBe(true);
    expect(view.send.disabled).toBe(true);
    expect(view.notice.textContent).toBe("Todavía no has configurado ningún proveedor de IA.");
    expect(view.configure.hidden).toBe(false);
    view.configure.click();
    expect(view.posted).toContainEqual({ type: "openProviders" });
  });

  it("activa la lista y el envío cuando llega un proveedor a un chat abierto sin proveedores", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [], auto });

    view.receive({ type: "selection", pairs: [openai], selected: { providerId: "openai", model: "gpt-4.1" }, auto });

    expect(view.model.disabled).toBe(false);
    expect(view.model.selectedOptions[0]?.textContent).toBe("gpt-4.1");
    expect(view.send.disabled).toBe(false);
    expect(view.notice.textContent).toBe("");
    expect(view.configure.hidden).toBe(true);
  });

  it("con todas las claves inválidas deja la lista en gris y el envío desactivado", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [anthropic], auto });

    expect(view.model.disabled).toBe(false);
    expect(view.send.disabled).toBe(true);
    expect(view.notice.textContent).toBe("Ninguno de tus proveedores está disponible. Revisa sus claves en Proveedores.");
    expect(view.configure.hidden).toBe(false);
  });

  it("sin pareja elegida avisa y no deja enviar hasta elegir otra, que comunica a la extensión", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai, openaiMini], auto });

    expect(view.notice.textContent).toBe("El modelo que tenías elegido ya no está disponible. Elige otro.");
    expect(view.configure.hidden).toBe(true);
    expect(view.send.disabled).toBe(true);
    expect(view.model.selectedOptions[0]?.textContent).toBe("Elige un modelo");

    view.choose(JSON.stringify(["openai", "gpt-4.1-mini"]));
    expect(view.posted).toContainEqual({ type: "select", providerId: "openai", model: "gpt-4.1-mini" });
    expect(view.send.disabled).toBe(false);
    expect(view.notice.textContent).toBe("");
  });

  it("sin pareja elegida y con opciones no disponibles muestra también su motivo y el botón para configurarlas", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai, anthropic], auto });

    expect(view.notice.textContent).toBe(
      "El modelo que tenías elegido ya no está disponible. Elige otro. Anthropic: clave inválida, revísala en Proveedores.",
    );
    expect(view.configure.hidden).toBe(false);
    expect(view.send.disabled).toBe(true);
  });

  it("envía el texto con la pareja elegida y solo limpia el campo cuando la extensión lo acepta", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Hola";

    view.send.click();
    expect(view.posted).toContainEqual({ type: "send", text: "Hola", providerId: "openai", model: "gpt-4.1" });
    expect(view.prompt.value).toBe("Hola");
    expect(view.send.disabled).toBe(true);
    expect(view.model.disabled).toBe(true);

    view.receive({ type: "accepted" });
    expect(view.prompt.value).toBe("");
    expect(view.messages.textContent).toContain("Hola");
    expect(view.messages.textContent).toContain("Enviando…");
  });

  it("al aceptar el envío conserva lo que el usuario haya escrito mientras esperaba", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Hola";
    view.send.click();

    view.prompt.value = "Hola, y otra pregunta";
    view.receive({ type: "accepted" });

    expect(view.prompt.value).toBe("Hola, y otra pregunta");
    expect(view.messages.textContent).toContain("Hola");
  });

  it("si la pareja no está disponible conserva el texto, muestra el aviso y deja elegir otra", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai, openaiMini], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Hola";
    view.send.click();

    view.receive({ type: "selection", pairs: [{ ...openai, available: false, reason: anthropic.reason }, openaiMini], auto });
    view.receive({ type: "unavailable", message: "OpenAI · gpt-4.1 ya no está disponible. Elige otro modelo; tu mensaje sigue aquí." });

    expect(view.prompt.value).toBe("Hola");
    expect(view.messages.textContent).not.toContain("Hola");
    expect(view.notice.textContent).toBe("OpenAI · gpt-4.1 ya no está disponible. Elige otro modelo; tu mensaje sigue aquí.");
    expect(view.model.disabled).toBe(false);
  });

  it("envía con Ctrl+Enter y con Cmd+Enter, pero no con Enter solo", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Uno";
    view.keydown({ key: "Enter" });
    expect(view.posted.filter((message) => (message as { type: string }).type === "send")).toHaveLength(0);

    view.keydown({ key: "Enter", ctrlKey: true });
    view.receive({ type: "accepted" });
    view.receive({ type: "reply", text: "Respuesta" });
    view.prompt.value = "Dos";
    view.keydown({ key: "Enter", metaKey: true });

    expect(view.posted.filter((message) => (message as { type: string }).type === "send")).toEqual([
      { type: "send", text: "Uno", providerId: "openai", model: "gpt-4.1" },
      { type: "send", text: "Dos", providerId: "openai", model: "gpt-4.1" },
    ]);
  });

  it("muestra la respuesta como texto y vuelve a activar el compositor", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Hola";
    view.send.click();
    view.receive({ type: "accepted" });

    view.receive({ type: "reply", text: "<img src=x>" });

    expect(view.messages.textContent).toContain("<img src=x>");
    expect(view.messages.querySelector("img")).toBeNull();
    expect(view.messages.textContent).not.toContain("Enviando…");
    expect(view.send.disabled).toBe(false);
    expect(view.model.disabled).toBe(false);
  });

  it("tras un error deja elegir otra pareja y reintenta con la elegida en ese momento", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai, openaiMini], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Hola";
    view.send.click();
    view.receive({ type: "accepted" });
    view.receive({ type: "error", message: "El proveedor no devolvió una respuesta válida." });

    expect(view.error.textContent).toBe("El proveedor no devolvió una respuesta válida.");
    expect(view.retry.hidden).toBe(false);
    expect(view.model.disabled).toBe(false);
    view.choose(JSON.stringify(["openai", "gpt-4.1-mini"]));
    view.retry.click();

    expect(view.posted.at(-1)).toEqual({ type: "retry", providerId: "openai", model: "gpt-4.1-mini" });
  });

  it("si la pareja no está disponible al reintentar, deja volver a reintentar con otra", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai, openaiMini], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.prompt.value = "Hola";
    view.send.click();
    view.receive({ type: "accepted" });
    view.receive({ type: "error", message: "El proveedor no devolvió una respuesta válida." });
    view.retry.click();

    view.receive({ type: "selection", pairs: [{ ...openai, available: false, reason: anthropic.reason }, openaiMini], auto });
    view.receive({ type: "unavailable", message: "OpenAI · gpt-4.1 ya no está disponible. Elige otro modelo; tu mensaje sigue aquí." });

    expect(view.messages.textContent).not.toContain("Enviando…");
    expect(view.retry.hidden).toBe(false);
    view.choose(JSON.stringify(["openai", "gpt-4.1-mini"]));
    view.retry.click();
    expect(view.posted.at(-1)).toEqual({ type: "retry", providerId: "openai", model: "gpt-4.1-mini" });
  });

  it("no ofrece reintento si el error lo impide", async () => {
    const view = await load();
    view.receive({ type: "selection", pairs: [openai], selected: { providerId: "openai", model: "gpt-4.1" }, auto });
    view.receive({ type: "error", message: "No se pudo completar la petición.", canRetry: false });

    expect(view.error.textContent).toBe("No se pudo completar la petición.");
    expect(view.retry.hidden).toBe(true);
  });
});

it("muestra la versión redactada del prompt aceptado y vacía el compositor", async () => {
  const view = await load();
  view.receive({ type: "selection", pairs: [openai], selected: openai, auto });
  const key = "credencial-ficticia-sin-patron";
  view.prompt.value = `Revisa ${key}`;
  view.keydown({ key: "Enter", ctrlKey: true });

  view.receive({ type: "accepted", text: "Revisa <SECRET_API_KEY>" });

  expect(view.messages.querySelector(".user")?.textContent).toBe("Revisa <SECRET_API_KEY>");
  expect(view.prompt.value).toBe("");
});
