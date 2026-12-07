import { hideApiKey, type DetectionMetadata } from "../masking/mask-secrets";
import type { ChatHistory } from "./chatHistory";
import { createDetectionReport, type DetectionReport } from "./detectionReport";
import { ProviderError, readApiKey, sendPrompt, type CredentialReader, type PromptRequest } from "./sendPrompt";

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
}): Promise<{ ok: false; message: string } | { ok: true; reply: string }> {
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
  let reply: string;
  try {
    reply = await sendPrompt({ provider: options.provider, model: options.model, prompt: prompt.content }, {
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
  return { ok: true, reply: hideApiKey(displayText, apiKey) };
}
