import { hideApiKey, type MaskedText } from "../masking/mask-secrets";
import type { RequestTokenUsage } from "../persistence/requestHistory";
import { readProviderUsage, type ProviderUsageNotice } from "./providerUsage";

export type { MaskedText } from "../masking/mask-secrets";

export interface ChatEndpoint {
  readonly url: string;
  readonly protocol: "chat-completions" | "anthropic-messages" | "chatgpt-responses";
}

export const chatGptSubscriptionEndpoint = { url: "https://api.openai.com/v1/responses", protocol: "chatgpt-responses" } as const;
export const chatGptSubscriptionId = "chatgpt-subscription";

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

const errorMessages = {
  NETWORK: "No se pudo conectar con el proveedor.",
  AUTHENTICATION: "No se pudo autenticar la petición al proveedor.",
  ENDPOINT: "La dirección HTTPS del proveedor no es válida.",
  PROVIDER: "El proveedor no devolvió una respuesta válida.",
  SUBSCRIPTION_LIMIT: "Se alcanzó un límite de ChatGPT. Consulta el uso de tu plan en Proveedores antes de reintentar.",
  SUBSCRIPTION_ACCESS: "ChatGPT no permite usar el plan con esta cuenta o espacio. Revisa la conexión en Proveedores.",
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

function readReplyPayload(body: string): { choices?: unknown; content?: unknown; usage?: unknown } | null {
  try {
    return JSON.parse(body);
  } catch {
    throw new ProviderError("PROVIDER");
  }
}

function readUsage(usage: unknown): RequestTokenUsage {
  const fields = usage !== null && typeof usage === "object" ? usage as Record<string, unknown> : {};
  const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
  return {
    input: count(fields.prompt_tokens ?? fields.input_tokens),
    output: count(fields.completion_tokens ?? fields.output_tokens),
    total: count(fields.total_tokens),
  };
}

function readReplyText(payload: ReturnType<typeof readReplyPayload>, protocol: ChatEndpoint["protocol"]): string {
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

function subscriptionError(code: unknown, status?: number): ProviderError {
  if (code === "subscription_sharing_usage_limit_exceeded" || status === 429) return new ProviderError("SUBSCRIPTION_LIMIT");
  if (code === "subscription_sharing_user_not_eligible" || status === 403) return new ProviderError("SUBSCRIPTION_ACCESS");
  return new ProviderError(status === 401 ? "AUTHENTICATION" : "PROVIDER");
}

async function readSubscriptionReply(response: Response): Promise<{ text: string; usage: unknown }> {
  const reader = response.body?.getReader();
  if (!reader) throw new ProviderError("PROVIDER");
  const decoder = new TextDecoder();
  let buffer = "";
  let bytes = 0;
  const parts: string[] = [];
  try {
    for (;;) {
      const { value, done } = await reader.read().catch(() => { throw new ProviderError("NETWORK"); });
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 8 * 1024 * 1024) throw new ProviderError("PROVIDER");
      buffer += decoder.decode(value, { stream: true });
      let boundary = /\r?\n\r?\n/.exec(buffer);
      while (boundary) {
        const eventText = buffer.slice(0, boundary.index).split(/\r?\n/)
          .filter((line) => line.startsWith("data:")).map((line) => line.slice(5).replace(/^ /, "")).join("\n");
        buffer = buffer.slice(boundary.index + boundary[0].length);
        if (eventText && eventText !== "[DONE]") {
          let event: { type?: string; delta?: unknown; code?: unknown; response?: { usage?: unknown; error?: { code?: unknown } } };
          try { event = JSON.parse(eventText); } catch { throw new ProviderError("PROVIDER"); }
          if (event?.type === "response.output_text.delta" && typeof event.delta === "string") parts.push(event.delta);
          if (event?.type === "response.completed" && parts.length) return { text: parts.join(""), usage: event.response?.usage };
          if (event?.type === "response.failed" || event?.type === "response.incomplete" || event?.type === "error") {
            throw subscriptionError(event.response?.error?.code ?? event.code);
          }
        }
        boundary = /\r?\n\r?\n/.exec(buffer);
      }
    }
    throw new ProviderError("PROVIDER");
  } finally { void reader.cancel().catch(() => undefined); }
}

/** Avisa de cada intento HTTP completado, incluso si falla, con metadatos aptos para el historial. */
export async function sendPrompt(
  { provider, model, prompt }: PromptRequest,
  credentials: CredentialReader,
  onAttempt?: (attempt: { sentAt: number; tokens: RequestTokenUsage }) => void | Promise<void>,
  onUsage?: (notice: ProviderUsageNotice) => void,
): Promise<string> {
  const protocol = "protocol" in provider ? provider.protocol : "chat-completions";
  const endpoint = parseEndpoint("url" in provider ? provider.url : provider.chatCompletionsUrl);
  const usesSubscription = protocol === "chatgpt-responses";
  if ((usesSubscription || provider.id === chatGptSubscriptionId)
    && (!usesSubscription || provider.id !== chatGptSubscriptionId || endpoint.href !== chatGptSubscriptionEndpoint.url)) {
    throw new ProviderError("ENDPOINT");
  }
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
    body = usesSubscription
      ? JSON.stringify({ model, input: request.messages, store: false, stream: true })
      : JSON.stringify(request);
  }
  const sentAt = Date.now();
  let tokens = readUsage(undefined);
  const reportUsage = async (response: Response) => {
    if (onUsage === undefined) return;
    try {
      const notice = await readProviderUsage(provider.id, endpoint, response, key);
      if (notice !== undefined) onUsage(notice);
    } catch {
      // El aviso es informativo y nunca sustituye el resultado del envío.
    }
  };
  try {
    const response = await fetch(endpoint, {
      redirect: "error",
      method: "POST",
      headers,
      body,
      ...(usesSubscription ? { signal: AbortSignal.timeout(120_000) } : {}),
    }).catch(() => {
      throw new ProviderError("NETWORK");
    });
    if (!response.ok) {
      await reportUsage(response);
      if (!response.bodyUsed) void response.body?.cancel().catch(() => {});
      if (usesSubscription) throw subscriptionError(undefined, response.status);
      const authRejected = response.status === 401 || response.status === 403;
      throw new ProviderError(authRejected ? "AUTHENTICATION" : "PROVIDER");
    }
    if (usesSubscription) {
      const result = await readSubscriptionReply(response);
      tokens = readUsage(result.usage);
      if (result.text.includes(key)) throw new ProviderError("PROVIDER");
      return result.text;
    }
    const replyBody = await response.text().catch(() => {
      throw new ProviderError("NETWORK");
    });
    const payload = readReplyPayload(replyBody);
    tokens = readUsage(payload?.usage);
    const reply = readReplyText(payload, protocol);
    if (reply.includes(key)) throw new ProviderError("PROVIDER");
    await reportUsage(response);
    return reply;
  } finally {
    try {
      await onAttempt?.({ sentAt, tokens });
    } catch {
      // Un fallo de registro no sustituye la respuesta ni el error del proveedor.
    }
  }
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
