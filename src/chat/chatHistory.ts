import { maskSecrets } from "../masking/mask-secrets";
import type { SecretMapStore } from "../masking/secretMapStore";
import type { ChatStore, Chat, Message } from "../persistence/chatStore";

type DisplayMessage = Omit<Message, "content"> & { content: string };

export class ChatHistory {
  constructor(
    private readonly database: ChatStore,
    private readonly secretMaps: SecretMapStore,
  ) {}

  createChat(title: string): Promise<Chat> {
    return this.database.createChat({ title: maskSecrets(title) });
  }

  async savePrompt(chatId: string, text: string): Promise<Message> {
    const { requestId, content } = await this.secretMaps.maskPrompt(chatId, text);
    return this.database.appendMessage(chatId, { role: "user", content, requestId });
  }

  async getMessagesForDisplay(chatId: string): Promise<DisplayMessage[]> {
    const messages = this.database.getMessages(chatId);
    const restore = await this.secretMaps.loadRestorer(chatId);
    return messages.map((message) => ({ ...message, content: restore(message.requestId, message.content) }));
  }
}
