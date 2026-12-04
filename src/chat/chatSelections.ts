import type { Memento } from "vscode";
import type { ChatHistory } from "./chatHistory";
import type { ModelPair } from "./pairChooser";

/** Pareja elegida en cada chat, guardada en `globalState` solo con el proveedor y el modelo. */
export class ChatSelections {
  constructor(private readonly state: Pick<Memento, "get" | "update">) {}

  get(_chatId: string): ModelPair | undefined {
    return undefined;
  }

  async remember(_chatId: string, _pair: ModelPair): Promise<void> {}

  async forgetChat(_chatId: string): Promise<void> {}
}

/** Borra un chat y, después, la pareja que tenía guardada. */
export async function deleteChat(
  _history: Pick<ChatHistory, "deleteChat">,
  _selections: Pick<ChatSelections, "forgetChat">,
  _chatId: string,
): Promise<void> {}
