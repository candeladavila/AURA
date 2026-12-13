/** Respuesta del backend de cuentas ya leída. */
export interface HttpResponse {
  status: number;
  body: unknown;
}

/** Envía una petición al backend. Se inyecta para poder probar el cliente sin red. */
export type Transport = (request: {
  method: "GET" | "POST" | "DELETE";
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

/** Mensaje del error sin conexión con el backend (código 0). */
export const CONNECTION_FAILED_MESSAGE = "No se pudo conectar con el servidor de cuentas.";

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

  /** Origen HTTPS del servidor de cuentas, por ejemplo `https://localhost:8443`. */
  get origin(): string {
    return this.baseUrl.origin;
  }

  async register(user: NewAccount): Promise<Account> {
    return expected(await this.send<Account>("POST", "/auth/register", {}, user), isAccount);
  }

  async login(email: string, password: string): Promise<SessionToken> {
    return expected(await this.send<SessionToken>("POST", "/auth/login", {}, { email, password }), isSessionToken);
  }

  async logout(token: string): Promise<void> {
    await this.send<undefined>("POST", "/auth/logout", { authorization: `Bearer ${token}` });
  }

  /** Pide un código de recuperación. La respuesta es la misma esté o no registrado el correo. */
  async requestPasswordReset(email: string): Promise<void> {
    await this.send<unknown>("POST", "/auth/password-reset/request", {}, { email });
  }

  /** Fija la contraseña nueva con el código recibido por correo. */
  async confirmPasswordReset(token: string, newPassword: string): Promise<void> {
    await this.send<undefined>("POST", "/auth/password-reset/confirm", {}, { token, newPassword });
  }

  /** Solicita la baja de la cuenta de la sesión, confirmando la identidad con la contraseña actual (HU06). */
  async deleteAccount(token: string, currentPassword: string): Promise<void> {
    await this.send<undefined>("DELETE", "/auth/me", { authorization: `Bearer ${token}` }, { currentPassword });
  }

  /** Datos de la cuenta de la sesión (HU08-T02). */
  async me(token: string): Promise<Account> {
    return expected(await this.send<Account>("GET", "/auth/me", { authorization: `Bearer ${token}` }), isFullAccount);
  }

  private async send<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    headers: Record<string, string>,
    body?: unknown,
  ): Promise<T> {
    const request = {
      method,
      url: new URL(path, this.baseUrl),
      headers: body === undefined ? headers : { ...headers, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    };
    let response: HttpResponse;
    try {
      response = await this.transport(request);
    } catch {
      // Nunca se propaga el error original: podría incluir cabeceras con el token.
      throw new AccountApiError(0, CONNECTION_FAILED_MESSAGE);
    }
    if (response.status < 200 || response.status >= 300) {
      throw new AccountApiError(response.status, backendMessage(response.status, response.body));
    }
    return response.body as T;
  }
}

const UNEXPECTED = "El servidor de cuentas ha devuelto un error inesperado.";

/**
 * Mensaje que se puede mostrar al usuario: el del backend solo en los errores del cliente (4xx),
 * que son textos fijos. En cualquier otro caso, uno genérico, por si la respuesta trae datos sensibles.
 */
function backendMessage(status: number, body: unknown): string {
  const message = (body as { message?: unknown } | undefined)?.message;
  return status >= 400 && status < 500 && typeof message === "string" ? message : UNEXPECTED;
}

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

function isAccount(body: unknown): body is Account {
  const account = body as Partial<Account> | undefined;
  return isText(account?.id) && isText(account?.email);
}

/** Cuenta con todos sus datos, como la devuelve /auth/me. */
function isFullAccount(body: unknown): body is Account {
  const account = body as Partial<Account> | undefined;
  return isAccount(body) && typeof account?.firstName === "string" && typeof account.lastName === "string";
}

/** Texto que representa una fecha válida (Date.parse no devuelve NaN). */
export const isDateText = (value: unknown): value is string => isText(value) && !Number.isNaN(Date.parse(value));

function isSessionToken(body: unknown): body is SessionToken {
  const session = body as Partial<SessionToken> | undefined;
  return isText(session?.token) && isDateText(session?.expiresAt);
}

/** Una respuesta 2xx sin los datos esperados no se da por buena: así no se guarda una sesión vacía. */
function expected<T>(body: unknown, isValid: (body: unknown) => body is T): T {
  if (!isValid(body)) {
    throw new AccountApiError(0, "El servidor de cuentas ha devuelto una respuesta no válida.");
  }
  return body;
}
