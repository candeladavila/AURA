import type { Memento } from "vscode";
import type { ChatHistory } from "./chatHistory";
import type { PairOption } from "./availablePairs";
import type { ModelPair } from "./pairChooser";

const selectionsKey = "aura.chat.selections";

type StoredSelections = Record<string, unknown>;

function toPair(value: unknown): ModelPair | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const providerId: unknown = Reflect.get(value, "providerId");
  const model: unknown = Reflect.get(value, "model");
  if (typeof providerId !== "string" || typeof model !== "string") return undefined;
  return { providerId, model };
}

/** Pareja elegida en cada chat, guardada en `globalState` solo con el proveedor y el modelo. */
export class ChatSelections {
  constructor(private readonly state: Pick<Memento, "get" | "update">) {}

  get(chatId: string): ModelPair | undefined {
    const stored = this.read();
    if (!Object.hasOwn(stored, chatId)) return undefined;
    return toPair(stored[chatId]);
  }

  async remember(chatId: string, pair: ModelPair): Promise<void> {
    await this.state.update(selectionsKey, { ...this.read(), [chatId]: { providerId: pair.providerId, model: pair.model } });
  }

  async forgetChat(chatId: string): Promise<void> {
    const stored = { ...this.read() };
    delete stored[chatId];
    await this.state.update(selectionsKey, stored);
  }

  /** Pareja con la que empieza el chat. */
  initialPair(_chatId: string, _options: readonly PairOption[]): ModelPair | undefined {
    return undefined;
  }

  private read(): StoredSelections {
    const stored: unknown = this.state.get(selectionsKey);
    if (typeof stored !== "object" || stored === null) return {};
    return stored as StoredSelections;
  }
}

/** Borra un chat y, después, la pareja que tenía guardada. */
export async function deleteChat(
  history: Pick<ChatHistory, "deleteChat">,
  selections: Pick<ChatSelections, "forgetChat">,
  chatId: string,
): Promise<void> {
  await history.deleteChat(chatId);
  await selections.forgetChat(chatId);
}
