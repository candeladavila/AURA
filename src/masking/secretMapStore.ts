import type { SecretStorage } from "vscode";
import { maskReply, maskRequest, unmaskRequest, type MaskedText } from "./mask-secrets";

type SecretEntry = [marker: string, value: string];
type RequestMapping = [requestId: string, entries: SecretEntry[]];
type ChatMappings = Map<string, ReadonlyMap<string, string>>;

const keyForChat = (chatId: string) => `aura.secretMap.${chatId}`;

function isSecretEntry(entry: unknown): entry is SecretEntry {
  return Array.isArray(entry) && entry.length === 2
    && typeof entry[0] === "string" && typeof entry[1] === "string";
}

function isRequestMapping(mapping: unknown): mapping is RequestMapping {
  return Array.isArray(mapping) && mapping.length === 2 && typeof mapping[0] === "string"
    && Array.isArray(mapping[1]) && mapping[1].every(isSecretEntry);
}

export class SecretMapStore {
  constructor(private readonly storage: Pick<SecretStorage, "get" | "store" | "delete">) {}

  async maskPrompt(chatId: string, text: string, apiKeys?: Iterable<string>) {
    const mappings = await this.read(chatId);
    const knownValues = Array.from(mappings.values()).flatMap((mapping) => [...mapping.values()]);
    const { requestId, content, mapping, detections } = maskRequest(text, knownValues, apiKeys);
    // Conserva también las peticiones sin secretos para distinguirlas de un mapeo borrado.
    mappings.set(requestId, mapping);
    await this.write(chatId, mappings);
    return { requestId, content, detections };
  }

  async loadRestorer(chatId: string): Promise<(requestId: string | undefined, content: string) => string> {
    const mappings = await this.read(chatId);
    return (requestId, content) => {
      const mapping = requestId === undefined ? undefined : mappings.get(requestId);
      return mapping === undefined ? content : unmaskRequest(content, mapping);
    };
  }

  async maskReply(chatId: string, requestId: string, text: string): Promise<MaskedText> {
    const mappings = await this.read(chatId);
    const ownMapping = mappings.get(requestId);
    if (ownMapping === undefined) {
      throw new Error("El mapeo de la petición ya no está disponible.");
    }
    // Da prioridad al marcador propio si varias peticiones comparten un valor.
    const known = new Map(ownMapping);
    for (const mapping of mappings.values()) {
      for (const [marker, value] of mapping) known.set(marker, value);
    }
    return maskReply(text, known);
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
      if (serialized === undefined) return new Map();
      const mappings: unknown = JSON.parse(serialized);
      if (!Array.isArray(mappings) || !mappings.every(isRequestMapping)) {
        throw new Error("Formato de mapeo inválido.");
      }
      return new Map(mappings.map(([requestId, entries]) => [requestId, new Map(entries)]));
    } catch {
      throw new Error("No se pudo leer el mapeo del chat.");
    }
  }

  private async write(chatId: string, mappings: ChatMappings): Promise<void> {
    try {
      const serialized: RequestMapping[] = Array.from(mappings, ([requestId, entries]) => [requestId, [...entries]]);
      await this.storage.store(keyForChat(chatId), JSON.stringify(serialized));
    } catch {
      throw new Error("No se pudo guardar el mapeo del chat.");
    }
  }
}
