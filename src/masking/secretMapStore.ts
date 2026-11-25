import type { SecretStorage } from "vscode";

type Mapping = readonly (readonly [string, string])[];
export type ChatMappings = Map<string, Mapping>;

const keyForChat = (chatId: string) => `aura.secretMap.${chatId}`;

export class SecretMapStore {
  constructor(private readonly storage: Pick<SecretStorage, "get" | "store" | "delete">) {}

  async read(chatId: string): Promise<ChatMappings> {
    try {
      const serialized = await this.storage.get(keyForChat(chatId));
      return serialized === undefined ? new Map() : new Map(JSON.parse(serialized));
    } catch {
      throw new Error("No se pudo leer el mapeo del chat.");
    }
  }

  async write(chatId: string, mappings: ChatMappings): Promise<void> {
    try {
      await this.storage.store(keyForChat(chatId), JSON.stringify([...mappings]));
    } catch {
      throw new Error("No se pudo guardar el mapeo del chat.");
    }
  }
}
