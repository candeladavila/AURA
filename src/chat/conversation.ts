import type { ChatHistory } from "./chatHistory";
import { ProviderError, sendPrompt, type CredentialReader, type PromptRequest } from "./sendPrompt";

export async function sendConversation(options: {
  history: ChatHistory;
  chatId: string;
  text: string;
  model: string;
  provider: PromptRequest["provider"];
  credentials: CredentialReader;
}): Promise<{ ok: false; message: string } | { ok: true; reply: string }> {
  const prompt = await options.history.savePrompt(options.chatId, options.text);
  let reply: string;
  try {
    reply = await sendPrompt({ provider: options.provider, model: options.model, prompt: prompt.content }, options.credentials);
  } catch (error) {
    if (error instanceof ProviderError) return { ok: false, message: error.message };
    throw error;
  }
  await options.history.saveReply(options.chatId, prompt.requestId, reply);
  return { ok: true, reply };
}
