/** Información previa al uso de las API de estos proveedores (HU09-T13, RF-17). */
export const apiBillingNotices: ReadonlyMap<string, string> = new Map([
  ["openai", "OpenAI: en AURA se usa una API Key de OpenAI Platform. La API se factura aparte de ChatGPT y admite créditos de API ya reclamados."],
  ["anthropic", "Claude: en AURA se usa una API Key de Claude Console. El consumo va a esa organización y puede usar créditos de API de Max, Ultra o Team ya reclamados."],
  ["gemini", "Gemini: en AURA se usa una API Key de un proyecto de Google Cloud. Rigen su cuota gratuita o su facturación, separadas de Google AI Pro y Ultra. Una clave de pago puede usar créditos de API ya reclamados."],
]);
