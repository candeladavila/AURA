import type { ChoosePair } from "../chat/pairChooser";
import { createAutoRouter } from "./autoRouter";
import { createLevelChain, type ChainLevel, type Classify } from "./levelChain";
import { createLocalLlmLevel } from "./localLlmLevel";
import { createOllamaDecide } from "./ollamaDecide";
import { classifyByRules } from "./ruleLevel";

/** Lee un ajuste de `aura.routing` en el momento de cada envío. */
export type ReadSetting = (key: "experimental" | "localModel") => unknown;

export interface RouterSettingsOptions {
  readonly read: ReadSetting;
  readonly fetch?: typeof globalThis.fetch;
  /** Nivel 1 (embeddings y KNN) ya preparado para clasificar (#122). Sin él, la cadena no tiene nivel 1. */
  readonly level1?: Classify;
}

/**
 * Enrutador del modo Auto con los niveles disponibles en esta versión y los ajustes del usuario (HU12-T02):
 * - `aura.routing.experimental`: sin él, ningún nivel decide (ADR-006);
 * - `aura.routing.localModel`: modelo de decisión de Ollama para el nivel 2; vacío, el nivel 2 no está disponible.
 * El nivel 1 (`level1`) va entre las reglas y el LLM local; solo se consulta con el ajuste experimental activado,
 * así que sin él no se descarga su modelo.
 */
export function createRouterFromSettings(options: RouterSettingsOptions): ChoosePair {
  return createAutoRouter({
    isEnabled: () => options.read("experimental") === true,
    classify: (prompt) => {
      const levels: ChainLevel[] = [{ level: 0, classify: classifyByRules }];
      if (options.level1) levels.push({ level: 1, classify: options.level1 });
      const localModel = options.read("localModel");
      if (typeof localModel === "string" && localModel.trim()) {
        const decide = createOllamaDecide({ model: localModel.trim(), ...(options.fetch ? { fetch: options.fetch } : {}) });
        levels.push({ level: 2, classify: createLocalLlmLevel({ decide }) });
      }
      return createLevelChain(levels)(prompt);
    },
  });
}
