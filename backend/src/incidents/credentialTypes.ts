/**
 * Tipos de credencial que admite una incidencia (RF-14): los identificadores del catálogo de detección de la
 * extensión (`src/masking/secret-patterns.ts`) y `known-secret`, una API Key guardada en AURA. Solo se acepta
 * uno de estos: así nunca se guarda un texto libre que pudiera ser el valor de un secreto (RNF-01, ADR-015).
 * Si el catálogo añade un tipo, hay que añadirlo aquí; la prueba de contrato lo comprueba.
 */
export const CREDENTIAL_TYPES = [
  "aws-access-key-id",
  "github-token",
  "anthropic-api-key",
  "openrouter-api-key",
  "openai-api-key",
  "google-api-key",
  "groq-api-key",
  "xai-api-key",
  "huggingface-token",
  "docker-hub-token",
  "gitlab-token",
  "npm-token",
  "pypi-token",
  "stripe-secret-key",
  "slack-token",
  "slack-webhook",
  "private-key",
  "jwt",
  "url-credentials",
  "generic-quoted-assignment",
  "generic-unquoted-assignment",
  "known-secret",
] as const;

export type CredentialType = (typeof CREDENTIAL_TYPES)[number];
