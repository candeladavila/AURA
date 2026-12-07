import { CredentialStoreUnavailableError } from "../credentials/credentialStore";
import { hideApiKeys, type DetectionMetadata } from "../masking/mask-secrets";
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
  readChatApiKeys?: () => Promise<ReadonlyMap<string, string>>;
  preparedPrompt?: PreparedPrompt;
  onPrepared?: (prompt: PreparedPrompt, redactedText: string) => void | Promise<void>;
  /** Recibe el informe de la petición si el prompt tenía alguna detección. */
  onReport?: (report: DetectionReport) => void;
}): Promise<{ ok: false; message: string } | { ok: true; reply: string }> {
  let apiKey: string;
  let apiKeys: readonly string[];
  try {
    const configured = await options.readChatApiKeys?.();
    const credentials = configured === undefined
      ? options.credentials
      : { getApiKey: async (id: string) => configured.get(id) };
    apiKey = await readApiKey(credentials, options.provider.id);
    apiKeys = configured === undefined ? [apiKey] : [...configured.values()];
  } catch (error) {
    if (error instanceof ProviderError || error instanceof CredentialStoreUnavailableError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  const redactedText = hideApiKeys(options.text, apiKeys);
  const prompt = options.preparedPrompt
    ?? await options.history.savePromptWithDetections(options.chatId, options.text, apiKeys);
  await options.onPrepared?.(prompt, redactedText);
  const content = options.preparedPrompt ? hideApiKeys(prompt.content, apiKeys) : prompt.content;
  let reply: string;
  try {
    reply = await sendPrompt({ provider: options.provider, model: options.model, prompt: content }, {
      getApiKey: async () => apiKey,
    });
  } catch (error) {
    if (error instanceof ProviderError) return { ok: false, message: error.message };
    throw error;
  }
  const saved = await options.history.saveReply(options.chatId, prompt.requestId, hideApiKeys(reply, apiKeys));
  // Guardar la respuesta renueva la última actividad del chat, de la que depende el plazo de recuperación.
  if (prompt.detections.length > 0) options.onReport?.(createDetectionReport(prompt, saved.createdAt));
  const displayed = await options.history.getMessagesForDisplay(options.chatId);
  const displayText = displayed.find((message) => message.id === saved.id)?.content ?? saved.content;
  return { ok: true, reply: hideApiKeys(displayText, apiKeys) };
}
