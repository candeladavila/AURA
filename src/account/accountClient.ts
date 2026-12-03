/** Respuesta del backend de cuentas ya leída. */
export interface HttpResponse {
  status: number;
  body: unknown;
}

/** Envía una petición al backend. Se inyecta para poder probar el cliente sin red. */
export type Transport = (request: {
  method: "GET" | "POST";
  url: URL;
  headers: Record<string, string>;
  body?: string;
}) => Promise<HttpResponse>;

/** Cliente de la API del backend de cuentas (docs/backend/api-cuentas.md). */
export class AccountClient {
  constructor(_baseUrl: string, _transport: Transport) {
    throw new Error("No implementado");
  }
}
