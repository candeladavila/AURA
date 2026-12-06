import type { MaskedText } from "../masking/mask-secrets";

export type { MaskedText } from "../masking/mask-secrets";

export interface ChatEndpoint {
  readonly url: string;
  readonly protocol: "chat-completions" | "anthropic-messages";
}

export interface PromptRequest {
  /** Entrada del catálogo de confianza seleccionado por el llamador. */
  provider: { readonly id: string } & (ChatEndpoint | { readonly chatCompletionsUrl: string });
  model: string;
  prompt: MaskedText;
}

export interface CredentialReader {
  getApiKey(providerId: string): Promise<string | undefined>;
}

const ANTHROPIC_MAX_OUTPUT_TOKENS = 1024;
const API_KEY_MARKER = "<SECRET_API_KEY>";

export function hideApiKey(text: string, key: string | undefined): string {
  return key ? text.replaceAll(key, API_KEY_MARKER) : text;
}

const errorMessages = {
  NETWORK: "No se pudo conectar con el proveedor.",
  AUTHENTICATION: "No se pudo autenticar la petición al proveedor.",
  ENDPOINT: "La dirección HTTPS del proveedor no es válida.",
  PROVIDER: "El proveedor no devolvió una respuesta válida.",
};

export class ProviderError extends Error {
  constructor(readonly code: keyof typeof errorMessages) {
    super(errorMessages[code]);
    this.name = "ProviderError";
  }
}

export async function readApiKey(credentials: CredentialReader, providerId: string): Promise<string> {
  let key: string | undefined;
  try {
    key = await credentials.getApiKey(providerId);
  } catch {
    throw new ProviderError("AUTHENTICATION");
  }
  if (!key?.trim()) {
    throw new ProviderError("AUTHENTICATION");
  }
  return key;
}

function parseEndpoint(address: string): URL {
  let endpoint: URL;
  try {
    endpoint = new URL(address);
  } catch {
    throw new ProviderError("ENDPOINT");
  }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) {
    throw new ProviderError("ENDPOINT");
  }
  return endpoint;
}

function readReplyText(body: string, protocol: ChatEndpoint["protocol"]): string {
  let payload: { choices?: unknown; content?: unknown } | null;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new ProviderError("PROVIDER");
  }
  if (protocol === "anthropic-messages") {
    const blocks = payload?.content;
    if (!Array.isArray(blocks)) throw new ProviderError("PROVIDER");
    const textBlocks: string[] = [];
    for (const block of blocks) {
      if (block?.type !== "text") continue;
      if (typeof block.text !== "string") throw new ProviderError("PROVIDER");
      textBlocks.push(block.text);
    }
    if (textBlocks.length === 0) throw new ProviderError("PROVIDER");
    return textBlocks.join("");
  }
  const choices = payload?.choices;
  const text: unknown = Array.isArray(choices) ? choices[0]?.message?.content : undefined;
  if (typeof text !== "string") {
    throw new ProviderError("PROVIDER");
  }
  return text;
}

export async function sendPrompt(
  { provider, model, prompt }: PromptRequest,
  credentials: CredentialReader,
): Promise<string> {
  const protocol = "protocol" in provider ? provider.protocol : "chat-completions";
  const endpoint = parseEndpoint("url" in provider ? provider.url : provider.chatCompletionsUrl);
  const key = await readApiKey(credentials, provider.id);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const request = { model, messages: [{ role: "user", content: hideApiKey(prompt, key) }] };
  let body: string;
  if (protocol === "anthropic-messages") {
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    body = JSON.stringify({ ...request, max_tokens: ANTHROPIC_MAX_OUTPUT_TOKENS });
  } else {
    headers.Authorization = `Bearer ${key}`;
    body = JSON.stringify(request);
  }
  const response = await fetch(endpoint, {
    redirect: "error",
    method: "POST",
    headers,
    body,
  }).catch(() => {
    throw new ProviderError("NETWORK");
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    const authRejected = response.status === 401 || response.status === 403;
    throw new ProviderError(authRejected ? "AUTHENTICATION" : "PROVIDER");
  }
  const replyBody = await response.text().catch(() => {
    throw new ProviderError("NETWORK");
  });
  const reply = readReplyText(replyBody, protocol);
  if (reply.includes(key)) throw new ProviderError("PROVIDER");
  return reply;
}

export async function validateConnectivity(
  provider: { readonly id: string; readonly modelsUrl: string },
  credentials: CredentialReader | { readonly apiKey: string },
): Promise<"valid" | "invalid" | "network_error" | "provider_error"> {
  const endpoint = parseEndpoint(provider.modelsUrl);
  const key = "apiKey" in credentials
    ? await readApiKey({ getApiKey: async () => credentials.apiKey }, provider.id)
    : await readApiKey(credentials, provider.id);
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    response = await fetch(endpoint, {
      redirect: "error",
      signal: controller.signal,
      headers: provider.id === "anthropic"
        ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
        : provider.id === "gemini"
          ? { "x-goog-api-key": key }
          : { Authorization: `Bearer ${key}` },
    });
    if (provider.id === "gemini" && response.status === 400) {
      const body: unknown = await response.json().catch(() => undefined);
      if (typeof body === "object" && body !== null && "error" in body) {
        const error: unknown = body.error;
        if (typeof error === "object" && error !== null && "details" in error && Array.isArray(error.details)
          && error.details.some((detail: unknown) => typeof detail === "object" && detail !== null
            && "reason" in detail && detail.reason === "API_KEY_INVALID")) return "invalid";
      }
      return "provider_error";
    }
  } catch {
    return "network_error";
  } finally {
    clearTimeout(timeout);
  }
  void response.body?.cancel().catch(() => {});
  if (response.status === 401 || response.status === 403) return "invalid";
  return response.ok ? "valid" : "provider_error";
}

/** Integración provisional hasta que el catálogo y el almacén de proveedores estén disponibles. */
export async function runConnectivityCheck(deps: {
  secrets: { get(key: string): PromiseLike<string | undefined> };
  show(result: "valid" | "invalid" | "network_error" | "provider_error" | "credential_error" | "empty_key"): void;
  prompt?: () => PromiseLike<string | undefined>;
}): Promise<void> {
  try {
    let key = await deps.secrets.get("aura.apiKey.openai");
    if (!key && deps.prompt) {
      key = await deps.prompt();
      if (key === undefined) return;
      if (!key.trim()) {
        deps.show("empty_key");
        return;
      }
    }
    const result = await validateConnectivity(
      { id: "openai", modelsUrl: "https://api.openai.com/v1/models" },
      { apiKey: key ?? "" },
    );
    deps.show(result);
  } catch {
    deps.show("credential_error");
  }
}
