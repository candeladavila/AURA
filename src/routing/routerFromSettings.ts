import type { ChoosePair } from "../chat/pairChooser";

/** Lee un ajuste de `aura.routing` en el momento de cada envío. */
export type ReadSetting = (key: "experimental" | "localModel") => unknown;

export interface RouterSettingsOptions {
  readonly read: ReadSetting;
  readonly fetch?: typeof globalThis.fetch;
}

/** Enrutador del modo Auto con los niveles disponibles en esta versión y los ajustes del usuario (HU12-T02). */
export function createRouterFromSettings(_options: RouterSettingsOptions): ChoosePair {
  return async () => undefined;
}
