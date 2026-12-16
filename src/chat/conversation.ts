import { randomUUID } from "node:crypto";
import { CredentialStoreUnavailableError } from "../credentials/credentialStore";
import { hideApiKeys, type DetectionMetadata, type MaskedText } from "../masking/mask-secrets";
import { optimizePrompt, type CounterFor, type OptimizationInput, type OptimizationResult } from "../optimization/optimizePrompt";
import { tokenCounterFor } from "../optimization/tokenCounters";
import type { ChatHistory } from "./chatHistory";
import type { ModelPair, RoutingLevel } from "./pairChooser";
import { createDetectionReport, type DetectionReport } from "./detectionReport";
import { chatGptSubscriptionId, ProviderError, readApiKey, sendPrompt, type PromptRequest } from "./sendPrompt";
import type { ProviderUsageNotice } from "./providerUsage";

/** Aviso O-01 (docs/hu05-modulo-optimizacion.md). Es fijo para no filtrar contenido del prompt. */
export const OPTIMIZATION_FAILED_NOTICE = "No se pudo optimizar el prompt; se ha enviado sin optimizar.";

/** Optimiza para la pareja del envío. Un fallo nunca impide el envío: se envía el original enmascarado. */
async function optimizeSafely(
  input: OptimizationInput,
  optimize: typeof optimizePrompt = optimizePrompt,
  counterFor: CounterFor = tokenCounterFor,
): Promise<OptimizationResult> {
  const { prompt } = input;
  try {
    return await optimize(input, counterFor);
  } catch {
    return { status: "failed", original: prompt, optimized: prompt };
  }
}

/** Pareja de un envío en modo automático, ya resuelta con su destino del catálogo (HU12-T02). */
export type Route = (maskedPrompt: MaskedText) => Promise<{
  provider: PromptRequest["provider"];
  model: string;
  level?: RoutingLevel;
}>;

/** Pareja a la que se envió en modo automático, y el nivel que la eligió si alguno decidió. */
export interface RoutedPair {
  readonly providerId: string;
  readonly model: string;
  readonly level?: RoutingLevel;
}

type Target = Awaited<ReturnType<Route>>;

/** Pareja del envío: la que elige el modo automático o, si no hay enrutado o falla, la manual. */
async function routeSafely(route: Route | undefined, maskedPrompt: MaskedText, manual: Target): Promise<Target> {
  if (!route) return manual;
  try {
    return await route(maskedPrompt);
  } catch {
    return manual;
  }
}

type PreparedPrompt = { content: PromptRequest["prompt"]; requestId: string; detections: DetectionMetadata[] };

export async function sendConversation(options: {
  history: ChatHistory;
  chatId: string;
  text: string;
  model: string;
  provider: PromptRequest["provider"];
  readChatApiKeys: () => Promise<ReadonlyMap<string, string>>;
  subscription?: { accessToken(): Promise<string | undefined>; protectedValues(): Promise<readonly string[]> };
  preparedPrompt?: PreparedPrompt;
  onPrepared?: (prompt: PreparedPrompt, redactedText: string) => void | Promise<void>;
  reportIncidents?: (types: readonly DetectionMetadata["type"][], detectedAt: string) => Promise<void>;
  /** Recibe el informe de la petición si el prompt tenía alguna detección. */
  onReport?: (report: DetectionReport) => void;
  /** Solo en modo automático: elige la pareja con el original enmascarado ya guardado. */
  route?: Route;
  /** Recibe, tras un envío correcto, el prompt enmascarado y, si se optimizó, el optimizado que se envió (HU05-T04). */
  onSent?: (sent: { original: string; optimized?: string }) => void;
  /** Aviso de saldo o cuota asociado al destino que realmente recibe el envío. */
  onUsage?: (pair: ModelPair, notice: ProviderUsageNotice) => void;
  /** Optimizador y contadores; las pruebas de contrato los simulan (HU05-T02). */
  optimize?: typeof optimizePrompt;
  counterFor?: CounterFor;
}): Promise<{ ok: false; message: string } | { ok: true; reply: string; notice?: string; routed?: RoutedPair }> {
  let apiKey: string;
  let apiKeys: readonly string[];
  let configured: ReadonlyMap<string, string>;
  const readCredential = (id: string) => readApiKey({
    getApiKey: async (providerId) => providerId === chatGptSubscriptionId
      ? options.subscription?.accessToken() : configured.get(providerId),
  }, id);
  try {
    configured = await options.readChatApiKeys();
    apiKey = await readCredential(options.provider.id);
    apiKeys = [...configured.values(), ...(await options.subscription?.protectedValues() ?? [])];
  } catch (error) {
    if (error instanceof ProviderError || error instanceof CredentialStoreUnavailableError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  const redactedText = hideApiKeys(options.text, apiKeys);
  const prompt = options.preparedPrompt
    ?? await options.history.savePromptWithDetections(options.chatId, options.text, apiKeys);
  if (!options.preparedPrompt && options.reportIncidents && prompt.detections.length > 0) {
    const report = options.reportIncidents;
    const types = [...new Set(prompt.detections.map(({ type }) => type))];
    const detectedAt = new Date().toISOString();
    void Promise.resolve().then(() => report(types, detectedAt)).catch(() => undefined);
  }
  await options.onPrepared?.(prompt, redactedText);
  const maskedPrompt = options.preparedPrompt ? hideApiKeys(prompt.content, apiKeys) : prompt.content;
  const target = await routeSafely(options.route, maskedPrompt, { provider: options.provider, model: options.model });
  if (target.provider.id !== options.provider.id) {
    try {
      apiKey = await readCredential(target.provider.id);
    } catch (error) {
      if (error instanceof ProviderError) return { ok: false, message: error.message };
      throw error;
    }
  }
  const pair = { providerId: target.provider.id, model: target.model };
  const sentPair = { ...pair, ...(target.level === undefined ? {} : { level: target.level }) };
  await options.history.saveSentPair(options.chatId, prompt.requestId, sentPair);
  const optimization = await optimizeSafely({ prompt: maskedPrompt, pair }, options.optimize, options.counterFor);
  const outgoingPrompt = hideApiKeys(optimization.optimized, apiKeys);
  await options.history.saveOptimization(options.chatId, prompt.requestId,
    optimization.status === "optimized" ? outgoingPrompt : undefined);
  const { onUsage } = options;
  let reply: string;
  try {
    // La autorización puede haberse revocado mientras se preparaba el prompt.
    if (target.provider.id === chatGptSubscriptionId) apiKey = await readCredential(target.provider.id);
    reply = await sendPrompt({ provider: target.provider, model: target.model, prompt: outgoingPrompt }, {
      getApiKey: async () => apiKey,
    }, ({ sentAt, tokens }) => options.history.recordRequest(
      { id: randomUUID(), chatId: options.chatId, sentAt, pair: sentPair, tokens },
      prompt.detections,
    ), onUsage && ((notice) => onUsage(pair, notice)));
  } catch (error) {
    if (error instanceof ProviderError) return { ok: false, message: error.message };
    throw error;
  }
  options.onSent?.({ original: maskedPrompt, ...(optimization.status === "optimized" ? { optimized: outgoingPrompt } : {}) });
  const saved = await options.history.saveReply(options.chatId, prompt.requestId, hideApiKeys(reply, apiKeys));
  // Guardar la respuesta renueva la última actividad del chat, de la que depende el plazo de recuperación.
  if (prompt.detections.length > 0) options.onReport?.(createDetectionReport(prompt, saved.createdAt));
  const displayed = await options.history.getMessagesForDisplay(options.chatId);
  const displayText = displayed.find((message) => message.id === saved.id)?.content ?? saved.content;
  // La reidentificación puede recuperar una clave que ahora está configurada como API Key.
  return {
    ok: true,
    reply: hideApiKeys(displayText, apiKeys),
    ...(optimization.status === "failed" ? { notice: OPTIMIZATION_FAILED_NOTICE } : {}),
    ...(options.route ? { routed: sentPair } : {}),
  };
}
