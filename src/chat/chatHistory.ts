import { maskRequest, maskSecrets, unmaskRequest } from "../masking/mask-secrets";
import { SecretMapStore } from "../masking/secretMapStore";
import { ChatStore, type Chat, type Message } from "../persistence/chatStore";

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
    const { requestId, content, mapping } = maskRequest(text);
    if (mapping.size > 0) {
      const mappings = await this.secretMaps.read(chatId);
      mappings.set(requestId, [...mapping]);
      await this.secretMaps.write(chatId, mappings);
    }
    return this.database.appendMessage(chatId, { role: "user", content, requestId });
  }

  async getMessagesForDisplay(chatId: string): Promise<DisplayMessage[]> {
    const messages = this.database.getMessages(chatId);
    const mappings = await this.secretMaps.read(chatId);
    return messages.map((message) => {
      const mapping = message.requestId === undefined ? undefined : mappings.get(message.requestId);
      return mapping === undefined
        ? message
        : { ...message, content: unmaskRequest(message.content, new Map(mapping)) };
    });
  }
}
