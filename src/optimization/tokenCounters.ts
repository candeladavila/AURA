import { countTokens } from "gpt-tokenizer/encoding/o200k_base";
import type { MaskedText } from "../masking/mask-secrets";
import type { CounterFor, TokenCounter } from "./optimizePrompt";

/** Versión fijada en package.json: cambiarla cambia la medición de HU05-T06. */
const ID = "gpt-tokenizer@4.1.2/o200k_base";

/** Los tokens especiales que escriba el usuario se cuentan como texto, igual que los trata el proveedor. */
const count = async (text: MaskedText) => countTokens(text, { disallowedSpecial: new Set() });

const exact: TokenCounter = { id: ID, estimate: false, count };
const estimate: TokenCounter = { id: ID, estimate: true, count };

/**
 * Contador de tokens de cada pareja (supuesto O-S4 de docs/hu05-modulo-optimizacion.md). Funciona en local.
 * Es exacto para OpenAI, cuyos modelos usan el vocabulario `o200k_base`. Los demás proveedores tienen
 * vocabularios propios que no están disponibles en local, así que el conteo es una estimación.
 */
export const tokenCounterFor: CounterFor = (pair) => pair.providerId === "openai" ? exact : estimate;
