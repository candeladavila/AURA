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
  const key = await credentials.getApiKey(request.provider.id);
  const response = await fetch(request.provider.chatCompletionsUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: request.model, messages: [{ role: "user", content: request.prompt }] }),
  });
  const completion = await response.json() as { choices: { message: { content: string } }[] };
  return completion.choices[0].message.content;
}
