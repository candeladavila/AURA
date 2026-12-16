import { createHash, createPublicKey, randomBytes, randomUUID, verify } from "node:crypto";
import type { SecretStorage } from "vscode";
import { receiveChatGptAuthorization, type OpenBrowser } from "./chatGptLoopback";

const issuer = "https://auth.openai.com";
const resource = "https://api.openai.com/v1";
const usageScope = "chatgpt.tokens.use.direct";
const registrationKey = "aura.chatgpt.registration";
const hostKey = "aura.chatgpt.host";
const sessionError = "No se pudo verificar la conexión con ChatGPT.";

export interface ChatGptModel { id: string; label: string }
type Registration = { clientId: string; subject: string; accountHint?: string; session?: Session };
export interface ChatGptPlanView { models: ChatGptModel[]; accountHint?: string }
type Session = {
  accessToken: string; refreshToken: string; idToken: string;
  expiresAt: number; refreshAfter: number; models: ChatGptModel[];
};
type Vault = Pick<SecretStorage, "get" | "store" | "delete">;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function token(value: unknown): value is string {
  return typeof value === "string" && value.length < 32768 && /^[\x21-\x7e]+$/.test(value);
}

function decode(segment: string): Record<string, unknown> {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new Error(sessionError);
  return record(JSON.parse(Buffer.from(segment, "base64url").toString("utf8")));
}

function validateIdentity(idToken: string, jwks: Record<string, unknown>, clientId: string, nonce: string, now: number): Omit<Registration, "clientId" | "session"> {
  const [headerPart, claimsPart, signature, extra] = idToken.split(".");
  if (!headerPart || !claimsPart || !signature || extra !== undefined || !/^[A-Za-z0-9_-]+$/.test(signature)) {
    throw new Error(sessionError);
  }
  const header = decode(headerPart);
  const keys = Array.isArray(jwks.keys) ? jwks.keys.map(record) : [];
  const jwk = keys.find((key) => key.kty === "RSA" && key.kid === header.kid
    && (key.use === undefined || key.use === "sig") && (key.alg === undefined || key.alg === "RS256"));
  if (header.alg !== "RS256" || typeof header.kid !== "string" || header.crit !== undefined
    || !jwk || typeof jwk.n !== "string" || typeof jwk.e !== "string") throw new Error(sessionError);
  const publicKey = createPublicKey({ format: "jwk", key: { kty: "RSA", n: jwk.n, e: jwk.e } });
  if (!verify("RSA-SHA256", Buffer.from(headerPart + "." + claimsPart), publicKey, Buffer.from(signature, "base64url"))) {
    throw new Error(sessionError);
  }
  const claims = decode(claimsPart);
  const audience = Array.isArray(claims.aud) && claims.aud.length === 1 ? claims.aud[0] : claims.aud;
  if (claims.iss !== issuer || audience !== clientId || claims.nonce !== nonce
    || typeof claims.exp !== "number" || !Number.isFinite(claims.exp) || claims.exp * 1_000 <= now
    || (claims.nbf !== undefined && (typeof claims.nbf !== "number" || claims.nbf * 1_000 > now + 30_000))
    || typeof claims.sub !== "string" || !claims.sub.trim()) throw new Error(sessionError);
  const firstEmailLetter = typeof claims.email === "string" ? /^([a-z0-9])[^\s@]*@[^\s@]+$/i.exec(claims.email)?.[1] : undefined;
  return { subject: claims.sub, ...(firstEmailLetter ? { accountHint: firstEmailLetter + "•••@•••" } : {}) };
}

function sessionFromTokens(value: Record<string, unknown>, now: number, previous?: Session): Session {
  const { access_token, refresh_token, token_type, expires_in, scope, earliest_refresh_at } = value;
  const idToken = previous?.idToken ?? value.id_token;
  const granted = typeof scope === "string" ? scope.split(/\s+/).includes(usageScope) : scope === undefined && Boolean(previous);
  if (!granted) throw new Error("La cuenta no concedió permiso para usar su plan de ChatGPT.");
  if (!token(access_token) || !token(refresh_token) || !token(idToken) || String(token_type).toLowerCase() !== "bearer"
    || typeof expires_in !== "number" || !Number.isSafeInteger(expires_in) || expires_in <= 0) throw new Error(sessionError);
  const earliest = typeof earliest_refresh_at === "number" ? earliest_refresh_at * 1_000
    : typeof earliest_refresh_at === "string" ? Date.parse(earliest_refresh_at) : now;
  return {
    accessToken: access_token, refreshToken: refresh_token, idToken,
    expiresAt: now + expires_in * 1_000,
    refreshAfter: Number.isFinite(earliest) ? earliest : now,
    models: previous?.models ?? [],
  };
}

export class ChatGptPlan {
  private pending: Promise<unknown> = Promise.resolve();

  constructor(private readonly vault: Vault, private readonly transport: typeof fetch = fetch, private readonly now = Date.now) {}

  async view(): Promise<ChatGptPlanView | undefined> {
    const { session, accountHint } = await this.registration() ?? {};
    return session && { models: session.models, ...(accountHint ? { accountHint } : {}) };
  }

  async hasRegistration(): Promise<boolean> {
    return (await this.registration()) !== undefined;
  }

  connect(openBrowser: OpenBrowser, signal?: AbortSignal, anotherAccount = false): Promise<{ models: ChatGptModel[] }> {
    return this.run(async () => {
      const saved = await this.registration();
      if (saved?.session) throw new Error("Desconecta primero la sesión de ChatGPT.");
      const previous = anotherAccount ? undefined : saved;
      const state = randomBytes(32).toString("base64url");
      const nonce = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      let hostId = await this.vault.get(hostKey);
      if (!hostId) {
        hostId = "urn:uuid:" + randomUUID();
        await this.vault.store(hostKey, hostId);
      }
      const callback = await receiveChatGptAuthorization({
        state, ...(previous ? { clientId: previous.clientId } : {}),
      }, (redirectUri) => {
        const url = new URL(issuer + "/api/accounts/authorize");
        url.search = new URLSearchParams({
          response_type: "code",
          client_id: previous?.clientId ?? "dynamic_agent_client",
          ...(previous ? {} : { agent_name_hint: "AURA" }),
          ext_agent_host_id: hostId,
          redirect_uri: redirectUri,
          resource,
          scope: `openid profile email offline_access resource.invoke ${usageScope}`,
          state, nonce, code_challenge_method: "S256",
          code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        }).toString();
        return url;
      }, openBrowser, signal);
      const value = await this.postToken({
        grant_type: "authorization_code", client_id: callback.clientId, code: callback.code,
        code_verifier: verifier, redirect_uri: callback.redirectUri, resource,
      }, signal);
      const session = sessionFromTokens(value, this.now());
      const jwks = await this.fetchJson(issuer + "/.well-known/jwks.json", {}, signal);
      const identity = validateIdentity(session.idToken, jwks, callback.clientId, nonce, this.now());
      if (previous && identity.subject !== previous.subject) throw new Error("La autorización corresponde a otra cuenta de ChatGPT.");
      session.models = await this.readModels(session.accessToken, signal);
      if (signal?.aborted) throw new Error("Se canceló la conexión con ChatGPT.");
      await this.vault.store(registrationKey, JSON.stringify({ clientId: callback.clientId, ...identity, session }));
      return { models: session.models };
    });
  }

  async protectedValues(): Promise<readonly string[]> {
    const session = (await this.registration())?.session;
    return session ? [session.accessToken, session.refreshToken, session.idToken] : [];
  }

  accessToken(): Promise<string | undefined> {
    return this.run(async () => (await this.verifySession())?.session.accessToken);
  }

  refreshModels(): Promise<{ models: ChatGptModel[] } | undefined> {
    return this.run(async () => {
      const current = await this.verifySession();
      if (!current) return undefined;
      const models = await this.readModels(current.session.accessToken);
      await this.vault.store(registrationKey, JSON.stringify({ ...current, session: { ...current.session, models } }));
      return { models };
    });
  }

  disconnect(): Promise<boolean> {
    return this.run(async () => {
      const current = await this.registration();
      if (!current?.session) return true;
      const { session, ...registration } = current;
      const { clientId } = registration;
      await this.vault.store(registrationKey, JSON.stringify(registration));
      try {
        const response = await this.transport(issuer + "/api/accounts/oauth/revoke", {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: clientId, token: session.refreshToken, token_type_hint: "refresh_token" }),
        });
        void response.body?.cancel().catch(() => undefined);
        return response.ok;
      } catch {
        return false;
      }
    });
  }

  private async verifySession(): Promise<(Registration & { session: Session }) | undefined> {
    const current = await this.registration();
    const session = current?.session;
    if (!current || !session) return undefined;
    const now = this.now();
    if (session.expiresAt > now && (session.expiresAt - now > 60_000 || session.refreshAfter > now)) {
      return { ...current, session };
    }
    if (session.refreshAfter > now) return undefined;
    const response = await this.postToken({
      grant_type: "refresh_token", client_id: current.clientId, refresh_token: session.refreshToken, resource,
    });
    const updated = { ...current, session: sessionFromTokens(response, this.now(), session) };
    await this.vault.store(registrationKey, JSON.stringify(updated));
    return updated;
  }

  private async readModels(accessToken: string, signal?: AbortSignal): Promise<ChatGptModel[]> {
    const result = await this.fetchJson(resource + "/models", { headers: { Authorization: `Bearer ${accessToken}` } }, signal);
    if (!Array.isArray(result.models)) throw new Error("ChatGPT no devolvió el catálogo de modelos del plan.");
    const models = new Map<string, ChatGptModel>();
    for (const raw of result.models) {
      const { visibility, slug, display_name } = record(raw);
      if (visibility !== "list" || typeof slug !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(slug)
        || typeof display_name !== "string" || !display_name.trim() || display_name.length > 200) continue;
      if (!models.has(slug)) models.set(slug, { id: slug, label: display_name.trim() });
    }
    return [...models.values()];
  }

  private async postToken(params: Record<string, string>, signal?: AbortSignal): Promise<Record<string, unknown>> {
    return this.fetchJson(issuer + "/api/accounts/oauth/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params),
    }, signal);
  }

  private async fetchJson(url: string, init: RequestInit, signal?: AbortSignal): Promise<Record<string, unknown>> {
    const timeout = AbortSignal.timeout(15_000);
    try {
      const response = await this.transport(url, { ...init, redirect: "error", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        throw new Error(sessionError);
      }
      return record(await response.json());
    } catch { throw new Error(sessionError); }
  }

  private async registration(): Promise<Registration | undefined> {
    const stored = await this.vault.get(registrationKey);
    if (!stored) return undefined;
    try {
      const saved = JSON.parse(stored) as Registration | null;
      if (!saved || typeof saved.clientId !== "string" || !/^oaiapp_[A-Za-z0-9_-]+$/.test(saved.clientId)
        || typeof saved.subject !== "string" || !saved.subject.trim()) return undefined;
      const { clientId, subject, accountHint, session } = saved;
      const registration = { clientId, subject, ...(typeof accountHint === "string" ? { accountHint } : {}) };
      return session && token(session.accessToken) && token(session.refreshToken) && token(session.idToken)
        && Number.isFinite(session.expiresAt) && Number.isFinite(session.refreshAfter) && Array.isArray(session.models)
        ? { ...registration, session } : registration;
    } catch { return undefined; }
  }

  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    this.pending = result.catch(() => undefined);
    return result;
  }
}
