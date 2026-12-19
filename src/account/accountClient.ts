import type { SecretIncident } from "../persistence/incidentQueue";
import { isRequestDetectionType } from "../persistence/requestHistory";

/** Respuesta del backend de cuentas ya leída. */
export interface HttpResponse {
  status: number;
  body: unknown;
}

/** Envía una petición al backend. Se inyecta para poder probar el cliente sin red. */
export type Transport = (request: {
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  url: URL;
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}) => Promise<HttpResponse>;

const INCIDENT_TIMEOUT_MS = 2_000;

export interface IncidentRange { from: string; to: string }

export interface NewAccount {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

/** Datos de la cuenta que se pueden modificar con PATCH /auth/me; solo van los que cambian. */
export type AccountChanges = Partial<Pick<Account, "firstName" | "lastName" | "email">>;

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

  /** Campo que indica el backend en un 400 (`field`), si lo indica. Nunca lleva el valor recibido. */
  declare readonly field?: string;

  constructor(
    readonly status: number,
    message: string,
    field?: string,
  ) {
    super(message);
    if (field !== undefined) this.field = field;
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

  /** Guarda los datos cambiados de la cuenta y devuelve la cuenta guardada (HU08-T09). */
  async updateProfile(token: string, changes: AccountChanges): Promise<Account> {
    return expected(await this.send<Account>("PATCH", "/auth/me", { authorization: `Bearer ${token}` }, changes), isFullAccount);
  }

  /** Cambia la contraseña: el backend comprueba la actual (HU08-T09). Solo un 204 indica que se ha cambiado. */
  async changePassword(token: string, currentPassword: string, newPassword: string): Promise<void> {
    const { status } = await this.request("PUT", "/auth/me/password", { authorization: `Bearer ${token}` }, { currentPassword, newPassword });
    if (status !== 204) {
      throw new AccountApiError(status, INVALID_RESPONSE);
    }
  }

  /** Solicita la baja de la cuenta de la sesión, confirmando la identidad con la contraseña actual (HU06). */
  async deleteAccount(token: string, currentPassword: string): Promise<void> {
    await this.send<undefined>("DELETE", "/auth/me", { authorization: `Bearer ${token}` }, { currentPassword });
  }

  /** Datos de la cuenta de la sesión (HU08-T02). */
  async me(token: string): Promise<Account> {
    return expected(await this.send<Account>("GET", "/auth/me", { authorization: `Bearer ${token}` }), isFullAccount);
  }

  /** El cuerpo solo contiene los metadatos de RF-14; el usuario lo determina el token. */
  async recordIncident(token: string, { credentialType, detectedAt }: SecretIncident): Promise<void> {
    const { status } = await this.request("POST", "/incidents", { authorization: `Bearer ${token}` },
      { credentialType, detectedAt }, INCIDENT_TIMEOUT_MS);
    if (status !== 201) throw new AccountApiError(status, INVALID_RESPONSE);
  }

  /** Metadatos de incidencias de la cuenta de la sesión, en orden de detección descendente. */
  async listIncidents(token: string, range?: IncidentRange): Promise<SecretIncident[]> {
    const path = range ? "/incidents?" + new URLSearchParams({ from: range.from, to: range.to }) : "/incidents";
    let response: HttpResponse;
    try {
      response = await this.request("GET", path, { authorization: `Bearer ${token}` }, undefined, INCIDENT_TIMEOUT_MS);
    } catch (error) {
      const status = error instanceof AccountApiError ? error.status : 0;
      throw new AccountApiError(status, status === 401 ? "La sesión no es válida." : "No se pudieron consultar las incidencias.");
    }
    const incidents = (response.body as { incidents?: unknown } | null)?.incidents;
    if (response.status !== 200 || !Array.isArray(incidents)) throw new AccountApiError(0, INVALID_RESPONSE);
    return incidents.map((incident: unknown) => {
      const { credentialType, detectedAt } = (incident as Partial<SecretIncident> | null) ?? {};
      if (typeof credentialType !== "string" || !isRequestDetectionType(credentialType)
        || !isDateText(detectedAt) || new Date(detectedAt).toISOString() !== detectedAt) {
        throw new AccountApiError(0, INVALID_RESPONSE);
      }
      return { credentialType, detectedAt };
    });
  }

  private async send<T>(
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    path: string,
    headers: Record<string, string>,
    body?: unknown,
  ): Promise<T> {
    return (await this.request(method, path, headers, body)).body as T;
  }

  /** Envía la petición y devuelve el código y el cuerpo de una respuesta 2xx; los demás casos los convierte en AccountApiError. */
  private async request(
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    path: string,
    headers: Record<string, string>,
    body?: unknown,
    timeoutMs?: number,
  ): Promise<HttpResponse> {
    const request = {
      method,
      url: new URL(path, this.baseUrl),
      headers: body === undefined ? headers : { ...headers, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    };
    let response: HttpResponse;
    try {
      if (timeoutMs === undefined) {
        response = await this.transport(request);
      } else {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const deadline = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error("timeout"));
          }, timeoutMs);
        });
        try {
          response = await Promise.race([this.transport({ ...request, signal: controller.signal }), deadline]);
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Nunca se propaga el error original: podría incluir cabeceras con el token.
      throw new AccountApiError(0, CONNECTION_FAILED_MESSAGE);
    }
    if (response.status < 200 || response.status >= 300) {
      throw new AccountApiError(response.status, backendMessage(response.status, response.body), invalidField(response.status, response.body));
    }
    return response;
  }
}

const UNEXPECTED = "El servidor de cuentas ha devuelto un error inesperado.";
const INVALID_RESPONSE = "El servidor de cuentas ha devuelto una respuesta no válida.";

/**
 * Mensaje que se puede mostrar al usuario: el del backend solo en los errores del cliente (4xx),
 * que son textos fijos. En cualquier otro caso, uno genérico, por si la respuesta trae datos sensibles.
 */
function backendMessage(status: number, body: unknown): string {
  const message = (body as { message?: unknown } | undefined)?.message;
  return status >= 400 && status < 500 && typeof message === "string" ? message : UNEXPECTED;
}

/** Campo no válido que indica un 400 del backend, solo si es texto. */
function invalidField(status: number, body: unknown): string | undefined {
  const field = (body as { field?: unknown } | undefined)?.field;
  return status === 400 && typeof field === "string" ? field : undefined;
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
    throw new AccountApiError(0, INVALID_RESPONSE);
  }
  return body;
}
