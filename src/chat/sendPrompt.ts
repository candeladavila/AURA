import type { MaskedText } from "../masking/mask-secrets";

export type { MaskedText } from "../masking/mask-secrets";

export interface PromptRequest {
  /** Entrada del catálogo de confianza seleccionado por el llamador. */
  provider: { readonly id: string; readonly chatCompletionsUrl: string };
  model: string;
  prompt: MaskedText;
}

export interface CredentialReader {
  getApiKey(providerId: string): Promise<string | undefined>;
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

async function readApiKey(credentials: CredentialReader, providerId: string): Promise<string> {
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

function readReplyText(body: string): string {
  let choices: unknown;
  try {
    choices = JSON.parse(body)?.choices;
  } catch {
    throw new ProviderError("PROVIDER");
  }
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
  const endpoint = parseEndpoint(provider.chatCompletionsUrl);
  const key = await readApiKey(credentials, provider.id);
  const response = await fetch(endpoint, {
    redirect: "error",
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
  }).catch(() => {
    throw new ProviderError("NETWORK");
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    const authRejected = response.status === 401 || response.status === 403;
    throw new ProviderError(authRejected ? "AUTHENTICATION" : "PROVIDER");
  }
  const body = await response.text().catch(() => {
    throw new ProviderError("NETWORK");
  });
  return readReplyText(body);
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
