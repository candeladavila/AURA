import type { DetectionMetadata } from "../masking/mask-secrets";
import type { ChatHistory } from "./chatHistory";
import { createDetectionReport, type DetectionReport } from "./detectionReport";
import { hideApiKey, ProviderError, sendPrompt, type CredentialReader, type PromptRequest } from "./sendPrompt";

type PreparedPrompt = { content: PromptRequest["prompt"]; requestId: string; detections: DetectionMetadata[] };

export async function sendConversation(options: {
  history: ChatHistory;
  chatId: string;
  text: string;
  model: string;
  provider: PromptRequest["provider"];
  credentials: CredentialReader;
  preparedPrompt?: PreparedPrompt;
  onPrepared?: (prompt: PreparedPrompt) => void;
  /** Recibe el informe de la petición si el prompt tenía alguna detección. */
  onReport?: (report: DetectionReport) => void;
}): Promise<{ ok: false; message: string } | { ok: true; reply: string }> {
  const prompt = options.preparedPrompt ?? await options.history.savePromptWithDetections(options.chatId, options.text);
  options.onPrepared?.(prompt);
  let apiKey: string | undefined;
  let reply: string;
  try {
    reply = await sendPrompt({ provider: options.provider, model: options.model, prompt: prompt.content }, {
      getApiKey: async (id) => {
        apiKey = await options.credentials.getApiKey(id);
        return apiKey;
      },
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
