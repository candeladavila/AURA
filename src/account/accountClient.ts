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

export interface NewAccount {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface Account {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

/** Token de sesión y su caducidad, tal como los devuelve /auth/login. */
export interface SessionToken {
  token: string;
  expiresAt: string;
}

/** Error de la API con el código HTTP (0 si no hubo conexión) y un mensaje apto para mostrar. */
export class AccountApiError extends Error {
  override readonly name = "AccountApiError";

  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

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

  async register(_user: NewAccount): Promise<Account> {
    throw new Error("No implementado");
  }

  async login(_email: string, _password: string): Promise<SessionToken> {
    throw new Error("No implementado");
  }

  async me(_token: string): Promise<Account> {
    throw new Error("No implementado");
  }

  async logout(_token: string): Promise<void> {
    throw new Error("No implementado");
  }
}
