import { hideApiKey, type DetectionMetadata, type MaskedText } from "../masking/mask-secrets";
import { optimizePrompt, type CounterFor, type OptimizationResult } from "../optimization/optimizePrompt";
import { tokenCounterFor } from "../optimization/tokenCounters";
import type { ChatHistory } from "./chatHistory";
import { createDetectionReport, type DetectionReport } from "./detectionReport";
import { ProviderError, readApiKey, sendPrompt, type CredentialReader, type PromptRequest } from "./sendPrompt";

/** Aviso O-01 (docs/hu05-modulo-optimizacion.md). Es fijo para no filtrar contenido del prompt. */
export const OPTIMIZATION_FAILED_NOTICE = "No se pudo optimizar el prompt; se ha enviado sin optimizar.";

/** Optimiza para la pareja del envío. Un fallo nunca impide el envío: se envía el original enmascarado. */
async function optimizeSafely(
  options: { provider: { id: string }; model: string; optimize?: typeof optimizePrompt; counterFor?: CounterFor },
  prompt: MaskedText,
): Promise<OptimizationResult> {
  const optimize = options.optimize ?? optimizePrompt;
  const pair = { providerId: options.provider.id, model: options.model };
  try {
    return await optimize({ prompt, pair }, options.counterFor ?? tokenCounterFor);
  } catch {
    return { status: "failed", original: prompt, optimized: prompt };
  }
}

type PreparedPrompt = { content: PromptRequest["prompt"]; requestId: string; detections: DetectionMetadata[] };

export async function sendConversation(options: {
  history: ChatHistory;
  chatId: string;
  text: string;
  model: string;
  provider: PromptRequest["provider"];
  credentials: CredentialReader;
  preparedPrompt?: PreparedPrompt;
  onPrepared?: (prompt: PreparedPrompt, redactedText: string) => void | Promise<void>;
  /** Recibe el informe de la petición si el prompt tenía alguna detección. */
  onReport?: (report: DetectionReport) => void;
  /** Optimizador y contadores; las pruebas de contrato los simulan (HU05-T02). */
  optimize?: typeof optimizePrompt;
  counterFor?: CounterFor;
}): Promise<{ ok: false; message: string } | { ok: true; reply: string; notice?: string }> {
  let apiKey: string;
  try {
    apiKey = await readApiKey(options.credentials, options.provider.id);
  } catch (error) {
    if (error instanceof ProviderError) return { ok: false, message: error.message };
    throw error;
  }

  const redactedText = hideApiKey(options.text, apiKey);
  const prompt = options.preparedPrompt ?? await options.history.savePromptWithDetections(options.chatId, options.text, apiKey);
  await options.onPrepared?.(prompt, redactedText);
  const optimization = await optimizeSafely(options, prompt.content);
  await options.history.saveOptimization(options.chatId, prompt.requestId,
    optimization.status === "optimized" ? optimization.optimized : undefined);
  let reply: string;
  try {
    reply = await sendPrompt({ provider: options.provider, model: options.model, prompt: optimization.optimized }, {
      getApiKey: async () => apiKey,
    });
  } catch (error) {
    if (error instanceof ProviderError) return { ok: false, message: error.message };
    throw error;
  }
  const saved = await options.history.saveReply(options.chatId, prompt.requestId, reply);
  // Guardar la respuesta renueva la última actividad del chat, de la que depende el plazo de recuperación.
  if (prompt.detections.length > 0) options.onReport?.(createDetectionReport(prompt, saved.createdAt));
  const displayed = await options.history.getMessagesForDisplay(options.chatId);
  const displayText = displayed.find((message) => message.id === saved.id)?.content ?? saved.content;
  return {
    ok: true,
    reply: hideApiKey(displayText, apiKey),
    ...(optimization.status === "failed" ? { notice: OPTIMIZATION_FAILED_NOTICE } : {}),
  };
}
