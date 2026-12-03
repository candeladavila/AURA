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
  private readonly baseUrl: URL;

  constructor(baseUrl: string, private readonly transport: Transport) {
    let url: URL | undefined;
    try {
      url = new URL(baseUrl);
    } catch {
      url = undefined;
    }
    if (url?.protocol !== "https:") {
      throw new Error("La dirección del servidor de cuentas debe usar HTTPS.");
    }
    this.baseUrl = url;
  }
}
