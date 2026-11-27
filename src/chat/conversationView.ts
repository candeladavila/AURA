import { sendConversation } from "./conversation";

type Options = Omit<Parameters<typeof sendConversation>[0], "text"> & {
  postMessage(message: unknown): PromiseLike<boolean>;
};

export async function handleConversationMessage(message: unknown, options: Options): Promise<void> {
  if (typeof message !== "object" || message === null || !('type' in message) || message.type !== "send"
    || !('text' in message) || typeof message.text !== "string" || !message.text.trim()) return;

  const result = await sendConversation({ ...options, text: message.text });
  if (!result.ok) {
    await options.postMessage({ type: "error", message: result.message });
    return;
  }
  await options.postMessage({ type: "reply", text: result.reply });
}
