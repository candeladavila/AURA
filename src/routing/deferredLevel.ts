import type { Classify } from "./levelChain";

/**
 * Nivel que necesita prepararse antes de clasificar, como el nivel 1, que descarga y carga su modelo (#122).
 * La primera consulta empieza la preparación sin esperarla: mientras dura, o si falla, el nivel se abstiene y la
 * cadena sigue con el nivel siguiente, así que ningún envío espera a la descarga. Si falla, la siguiente consulta
 * vuelve a intentarlo.
 */
export function createDeferredLevel(prepare: () => Promise<Classify>): Classify {
  let ready: Classify | undefined;
  let preparing: Promise<void> | undefined;
  return (prompt) => {
    if (ready) return ready(prompt);
    preparing ??= prepare().then(
      (level) => { ready = level; },
      () => { preparing = undefined; },
    );
    return undefined;
  };
}
