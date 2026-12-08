import type { ChoosePair } from "../chat/pairChooser";
import { createAutoRouter } from "./autoRouter";
import { createLevelChain, type ChainLevel } from "./levelChain";
import { createLocalLlmLevel } from "./localLlmLevel";
import { createOllamaDecide } from "./ollamaDecide";
import { classifyByRules } from "./ruleLevel";

/** Lee un ajuste de `aura.routing` en el momento de cada envío. */
export type ReadSetting = (key: "experimental" | "localModel") => unknown;

export interface RouterSettingsOptions {
  readonly read: ReadSetting;
  readonly fetch?: typeof globalThis.fetch;
}

/**
 * Enrutador del modo Auto con los niveles disponibles en esta versión y los ajustes del usuario (HU12-T02):
 * - `aura.routing.experimental`: sin él, ningún nivel decide (ADR-006);
 * - `aura.routing.localModel`: modelo de decisión de Ollama para el nivel 2; vacío, el nivel 2 no está disponible.
 * El nivel 1 necesita el runtime de embeddings, que llegará en una tarea posterior: hasta entonces no forma parte
 * de la cadena.
 */
export function createRouterFromSettings(options: RouterSettingsOptions): ChoosePair {
  return createAutoRouter({
    isEnabled: () => options.read("experimental") === true,
    classify: (prompt) => {
      const levels: ChainLevel[] = [{ level: 0, classify: classifyByRules }];
      const localModel = options.read("localModel");
      if (typeof localModel === "string" && localModel.trim()) {
        const decide = createOllamaDecide({ model: localModel.trim(), ...(options.fetch ? { fetch: options.fetch } : {}) });
        levels.push({ level: 2, classify: createLocalLlmLevel({ decide }) });
      }
      return createLevelChain(levels)(prompt);
    },
  });
}
