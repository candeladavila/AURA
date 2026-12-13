import { maskSecrets, type DetectionMetadata, type MaskedText } from "../masking/mask-secrets";
import type { SecretMapStore } from "../masking/secretMapStore";
import type { ChatStore, Chat, Message, SentPair } from "../persistence/chatStore";
import { createRequestHistoryEntry, type RequestHistoryEntry, type RequestHistoryFilter } from "../persistence/requestHistory";
import { secretRetentionMs } from "./secretRetention";

type DisplayMessage = Omit<Message, "content"> & { content: string };

function isMappingExpired(chat: Chat): boolean {
  return Date.now() - chat.lastActivityAt.getTime() >= secretRetentionMs;
}

export class ChatHistory {
  private pending = Promise.resolve();

  constructor(
    private readonly database: ChatStore,
    private readonly secretMaps: SecretMapStore,
  ) {}

  createChat(title: string): Promise<Chat> {
    return this.database.createChat({ title: maskSecrets(title) });
  }

  listChats(): Chat[] {
    return this.database.listChats();
  }

  recordRequest(
    metadata: Omit<RequestHistoryEntry, "detections">,
    detections: readonly Pick<DetectionMetadata, "type">[],
  ): Promise<void> {
    return this.run(() => this.database.requestHistory.save(createRequestHistoryEntry(metadata, detections)));
  }

  listRequests(filter?: RequestHistoryFilter): Promise<readonly RequestHistoryEntry[]> {
    return this.run(() => this.database.requestHistory.list(filter));
  }

  /** Borra todas las entradas del historial de peticiones, sin tocar los chats (HU06-T05). */
  deleteAllRequests(): Promise<void> {
    return this.run(() => this.database.requestHistory.deleteAll());
  }

  async savePrompt(chatId: string, text: string): Promise<Message & { requestId: string }> {
    const { detections: _detections, ...message } = await this.savePromptWithDetections(chatId, text);
    return message;
  }

  /** Como `savePrompt`, y devuelve también los metadatos de sus detecciones, sin valores originales. */
  savePromptWithDetections(chatId: string, text: string, apiKeys?: Iterable<string>): Promise<Message & {
    requestId: string;
    detections: DetectionMetadata[];
  }> {
    return this.run(async () => {
      const chat = this.database.getChat(chatId);
      if (!chat) throw new Error("El chat no existe.");
      await this.discardExpiredMapping(chat);
      const { requestId, content, detections } = await this.secretMaps.maskPrompt(chatId, text, apiKeys);
      const message = await this.database.appendMessage(chatId, { role: "user", content, requestId });
      return { ...message, requestId, detections };
    });
  }

  saveReply(chatId: string, requestId: string, text: string): Promise<Message> {
    return this.run(async () => {
      const chat = this.database.getChat(chatId);
      const belongsToChat = this.database.getMessages(chatId).some(
        (message) => message.role === "user" && message.requestId === requestId,
      );
      if (!chat || !belongsToChat) {
        throw new Error("La petición no pertenece al chat.");
      }
      await this.discardExpiredMapping(chat);
      const content = await this.secretMaps.maskReply(chatId, requestId, text);
      // No renueva un chat cuyo mapeo haya caducado durante la lectura segura.
      if (isMappingExpired(chat)) {
        await this.secretMaps.delete(chatId);
        throw new Error("El mapeo de la petición ya no está disponible.");
      }
      return this.database.appendMessage(chatId, { role: "assistant", content, requestId });
    });
  }

  /** Guarda el prompt optimizado y enmascarado de la petición, o `undefined` si se envió sin optimizar. */
  saveOptimization(chatId: string, requestId: string, optimized: MaskedText | undefined): Promise<void> {
    return this.run(() => this.database.setOptimization(chatId, requestId, optimized));
  }

  /** Registra la pareja con la que se envía la petición y el nivel del enrutador, si decidió alguno (HU12-T02). */
  saveSentPair(chatId: string, requestId: string, pair: SentPair): Promise<void> {
    return this.run(() => this.database.setSentPair(chatId, requestId, pair));
  }

  getSentPair(chatId: string, requestId: string): SentPair | undefined {
    return this.database.getSentPair(chatId, requestId);
  }

  getMaskedMessages(chatId: string): Message[] {
    return this.database.getMessages(chatId);
  }

  getMessagesForDisplay(chatId: string): Promise<DisplayMessage[]> {
    return this.run(async () => {
      const messages = this.database.getMessages(chatId);
      const chat = this.database.getChat(chatId);
      if (!chat || messages.length === 0) return messages;
      const restore = isMappingExpired(chat)
        ? undefined
        : await this.secretMaps.loadRestorer(chatId).catch(() => undefined);
      // La lectura del almacén seguro puede cruzar el límite de caducidad.
      if (isMappingExpired(chat)) {
        await this.secretMaps.delete(chatId).catch(() => undefined);
        return messages;
      }
      if (!restore) return messages;
      return messages.map((message) => ({ ...message, content: restore(message.requestId, message.content) }));
    });
  }

  clearExpiredMappings(): Promise<void> {
    return this.run(async () => {
      const expired = this.database.listChats().filter(isMappingExpired);
      await Promise.allSettled(expired.map(({ id }) => this.secretMaps.delete(id)));
    });
  }

  deleteChat(chatId: string): Promise<void> {
    return this.run(async () => {
      await this.secretMaps.delete(chatId);
      await this.database.deleteChat(chatId);
    });
  }

  clearMapping(chatId: string): Promise<void> {
    return this.run(() => this.secretMaps.delete(chatId));
  }

  close(): Promise<void> {
    return this.run(() => this.database.close());
  }

  private async discardExpiredMapping(chat: Chat): Promise<void> {
    if (isMappingExpired(chat)) await this.secretMaps.delete(chat.id);
  }

  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    this.pending = result.then(() => undefined, () => undefined);
    return result;
  }
}
