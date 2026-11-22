/** Tipo estructural compartido con el módulo de enmascarado y ChatStore (HU02-T02). */
export type MaskedText = string & { readonly __brand: "MaskedText" };

export interface PromptRequest {
  /** Entrada del catálogo de confianza seleccionado por el llamador. */
  provider: { readonly id: string; readonly chatCompletionsUrl: string };
  model: string;
  prompt: MaskedText;
}

export interface CredentialReader {
  getApiKey(providerId: string): Promise<string | undefined>;
}

export async function sendPrompt(request: PromptRequest, credentials: CredentialReader): Promise<string> {
  throw new Error("Envío pendiente de implementar.");
}
