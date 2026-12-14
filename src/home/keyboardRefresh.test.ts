import { expect, it } from "vitest";
import { renderHome } from "./homeView";

it("restaura el foco de navegación al actualizar el contenido", async () => {
  const { Window } = await import("happy-dom");
  let state: unknown;
  const load = () => {
    const page = new Window();
    const parsed = new page.DOMParser().parseFromString(renderHome([], [], "nonce", false, "providers"), "text/html");
    const script = parsed.querySelector("script")?.textContent ?? "";
    parsed.querySelector("script")?.remove();
    page.document.body.innerHTML = parsed.body.innerHTML;
    new Function("window", "document", "acquireVsCodeApi", script)(page, page.document, () => ({ postMessage() {}, getState: () => state, setState: (value: unknown) => { state = value; } }));
    return page;
  };
  const first = load();
  const button = first.document.querySelector<HTMLButtonElement>('[data-page="providers"]')!;
  button.focus();
  const second = load();
  expect(second.document.activeElement?.getAttribute("data-page")).toBe("providers");
  await first.happyDOM.close(); await second.happyDOM.close();
});
