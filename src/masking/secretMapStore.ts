import type { SecretStorage } from "vscode";
import { maskReply, maskRequest, unmaskRequest, type MaskedText } from "./mask-secrets";

type ChatMappings = Map<string, [string, string][]>;

const keyForChat = (chatId: string) => `aura.secretMap.${chatId}`;

export class SecretMapStore {
  constructor(private readonly storage: Pick<SecretStorage, "get" | "store" | "delete">) {}

  async maskPrompt(chatId: string, text: string) {
    const { requestId, content, mapping } = maskRequest(text);
    if (mapping.size > 0) {
      const mappings = await this.read(chatId);
      mappings.set(requestId, [...mapping]);
      await this.write(chatId, mappings);
    }
    return { requestId, content };
  }

  async loadRestorer(chatId: string): Promise<(requestId: string | undefined, content: string) => string> {
    const mappings = await this.read(chatId);
    const byRequest = new Map([...mappings].map(([id, entries]) => [id, new Map(entries)]));
    return (requestId, content) => {
      const mapping = requestId === undefined ? undefined : byRequest.get(requestId);
      return mapping === undefined ? content : unmaskRequest(content, mapping);
    };
  }

  async maskReply(chatId: string, requestId: string, text: string): Promise<MaskedText> {
    const mappings = await this.read(chatId);
    return maskReply(text, new Map(mappings.get(requestId)));
  }

  async delete(chatId: string): Promise<void> {
    try {
      await this.storage.delete(keyForChat(chatId));
    } catch {
      throw new Error("No se pudo borrar el mapeo del chat.");
    }
  }

  private async read(chatId: string): Promise<ChatMappings> {
    try {
      const serialized = await this.storage.get(keyForChat(chatId));
      return serialized === undefined ? new Map() : new Map(JSON.parse(serialized));
    } catch {
      throw new Error("No se pudo leer el mapeo del chat.");
    }
  }

  private async write(chatId: string, mappings: ChatMappings): Promise<void> {
    try {
      await this.storage.store(keyForChat(chatId), JSON.stringify([...mappings]));
    } catch {
      throw new Error("No se pudo guardar el mapeo del chat.");
    }
  }
}
