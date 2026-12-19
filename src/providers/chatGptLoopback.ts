import { createServer } from "node:http";

type Authorization = { code: string; clientId: string; redirectUri: string };
export type OpenBrowser = (url: URL) => PromiseLike<boolean>;

/** El navegador devuelve el código exclusivamente al host local y al intento que lo inició. */
export async function receiveChatGptAuthorization(
  expected: { state: string; clientId?: string },
  authorizationUrl: (redirectUri: string) => URL,
  openBrowser: OpenBrowser,
  signal?: AbortSignal,
): Promise<Authorization> {
  const cancelled = new Error("Se canceló la conexión con ChatGPT.");
  if (signal?.aborted) throw cancelled;
  let redirect: URL | undefined;
  let accept!: (value: Authorization) => void;
  let reject!: (error: Error) => void;
  const completed = new Promise<Authorization>((resolve, fail) => { accept = resolve; reject = fail; });
  void completed.catch(() => undefined);
  const server = createServer({ headersTimeout: 10_000, requestTimeout: 10_000 }, (request, response) => {
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Connection", "close");
    const invalid = () => { response.writeHead(400).end("La solicitud de conexión no es válida."); };
    if (!redirect || request.method !== "GET" || request.headers.host !== redirect.host || !request.url?.startsWith("/")) {
      invalid(); return;
    }
    let url: URL;
    try { url = new URL(request.url, redirect); } catch { invalid(); return; }
    if (url.origin !== redirect.origin || url.pathname !== redirect.pathname
      || url.searchParams.getAll("state").length !== 1 || url.searchParams.get("state") !== expected.state) {
      invalid(); return;
    }
    if (url.searchParams.has("error")) {
      response.end("ChatGPT no concedió acceso. Puedes volver a AURA.");
      reject(new Error("ChatGPT no concedió acceso al plan solicitado."));
      return;
    }
    const returned = url.searchParams.get("client_id");
    const clientId = returned ?? expected.clientId;
    const code = url.searchParams.get("code");
    if (!clientId || !/^oaiapp_[A-Za-z0-9_-]+$/.test(clientId) || clientId.length > 200
      || (expected.clientId !== undefined && expected.clientId !== clientId)
      || url.searchParams.getAll("client_id").length > 1 || url.searchParams.getAll("code").length !== 1
      || !code || !/^\S+$/.test(code) || code.length > 4096) {
      invalid(); return;
    }
    response.end("Código recibido. Vuelve a AURA para completar la conexión.");
    accept({ code, clientId, redirectUri: redirect.href });
  });
  const cancel = () => reject(cancelled);
  const timer = setTimeout(() => reject(new Error("Se agotó el tiempo para conectar con ChatGPT.")), 180_000);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await new Promise<void>((resolve, fail) => {
      server.once("error", fail);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (typeof address !== "object" || address === null || signal?.aborted) throw cancelled;
    redirect = new URL(`http://127.0.0.1:${address.port}/auth/callback`);
    const opened = Promise.resolve(openBrowser(authorizationUrl(redirect.href))).then((result) => {
      if (!result) throw new Error("No se pudo abrir el navegador para conectar con ChatGPT.");
    });
    const [result] = await Promise.all([completed, opened]);
    return result;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
    server.close();
  }
}
