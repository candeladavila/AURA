import { createServer, type AddressInfo, type Server } from "node:net";

/** Correo recibido por el servidor SMTP de pruebas. */
export interface ReceivedMail {
  from: string;
  to: string[];
  /** Cabeceras en bruto, tal como llegan. */
  headers: string;
  /** Cuerpo de texto ya decodificado (quoted-printable o base64). */
  text: string;
}

export interface FakeSmtpServer {
  port: number;
  mails: ReceivedMail[];
  close(): Promise<void>;
}

/** Decodifica el cuerpo según su Content-Transfer-Encoding. */
function decodeBody(headers: string, body: string): string {
  const encoding = /content-transfer-encoding:\s*([\w-]+)/i.exec(headers)?.[1]?.toLowerCase();
  if (encoding === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (encoding === "quoted-printable") {
    const joined = body.replace(/=\r\n/g, "");
    const bytes: number[] = [];
    for (let i = 0; i < joined.length; i++) {
      const hex = joined.slice(i + 1, i + 3);
      if (joined[i] === "=" && /^[0-9A-F]{2}$/i.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
      } else {
        bytes.push(joined.charCodeAt(i));
      }
    }
    return Buffer.from(bytes).toString("utf8");
  }
  return body;
}

/**
 * Servidor SMTP mínimo en 127.0.0.1 para probar el envío sin Mailpit.
 * Con `rejectRecipients`, rechaza cada destinatario con una respuesta que repite la dirección,
 * como hacen los servidores reales, para comprobar que no llega a los logs.
 */
export async function startFakeSmtpServer(options: { rejectRecipients?: boolean } = {}): Promise<FakeSmtpServer> {
  const mails: ReceivedMail[] = [];
  const server: Server = createServer((socket) => {
    let buffer = "";
    let inData = false;
    let current = { from: "", to: [] as string[] };
    socket.write("220 localhost ESMTP prueba\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          const raw = buffer.slice(0, end).replace(/^\.\./gm, ".");
          buffer = buffer.slice(end + 5);
          inData = false;
          const split = raw.indexOf("\r\n\r\n");
          const headers = raw.slice(0, split);
          mails.push({ ...current, headers, text: decodeBody(headers, raw.slice(split + 4)) });
          current = { from: "", to: [] };
          socket.write("250 OK\r\n");
          continue;
        }
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO" || command === "HELO") socket.write("250 localhost\r\n");
        else if (command === "MAIL") {
          current.from = /<(.*)>/.exec(line)?.[1] ?? "";
          socket.write("250 OK\r\n");
        } else if (command === "RCPT") {
          const address = /<(.*)>/.exec(line)?.[1] ?? "";
          if (options.rejectRecipients) socket.write(`550 5.1.1 <${address}>: Recipient address rejected\r\n`);
          else {
            current.to.push(address);
            socket.write("250 OK\r\n");
          }
        } else if (command === "DATA") {
          inData = true;
          socket.write("354 Fin con <CRLF>.<CRLF>\r\n");
        } else if (command === "QUIT") {
          socket.end("221 Adiós\r\n");
        } else socket.write("250 OK\r\n");
      }
    });
    socket.on("error", () => undefined);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    mails,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
