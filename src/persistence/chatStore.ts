import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import initSqlJs, { type Database } from "sql.js";
import { readQueuedIncidents, type IncidentQueue } from "./incidentQueue";
import {
  isRequestDetectionType, isValidDetectionCount, type RequestDetectionCount,
  type RequestHistoryEntry, type RequestHistoryFilter, type RequestHistoryStore,
} from "./requestHistory";
import type { MaskedText } from "../masking/mask-secrets";

export type { MaskedText } from "../masking/mask-secrets";

export type MessageRole = "user" | "assistant";

/** Pareja con la que se envió una petición y, en modo Auto, el nivel del enrutador que la eligió (HU12-T02). */
export interface SentPair {
  providerId: string;
  model: string;
  level?: 0 | 1 | 2;
}

export interface Chat {
  id: string;
  title: MaskedText;
  createdAt: Date;
  lastActivityAt: Date;
}

export interface Message {
  id: number;
  chatId: string;
  role: MessageRole;
  content: MaskedText;
  createdAt: Date;
  requestId?: string;
  /** Prompt optimizado y enmascarado del último envío o reintento (HU05-T05). Solo existe si el mensaje se optimizó (`optimized` = 1). */
  optimizedContent?: MaskedText;
}

type NewMessage = Pick<Message, "role" | "content" | "requestId">;
type ChatRow = [id: string, title: MaskedText, createdAt: number, lastActivityAt: number];

export interface ChatStoreOptions {
  /** Reloj en milisegundos; por defecto, `Date.now`. */
  now?: () => number;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_activity_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    request_id TEXT,
    optimized_content TEXT,
    optimized INTEGER NOT NULL DEFAULT 0 CHECK (optimized IN (0, 1)),
    sent_provider_id TEXT,
    sent_model TEXT,
    routing_level INTEGER CHECK (routing_level IN (0, 1, 2))
  );
  CREATE INDEX IF NOT EXISTS messages_by_chat ON messages(chat_id, id);
  CREATE TABLE IF NOT EXISTS request_history (
    id TEXT PRIMARY KEY NOT NULL,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    sent_at INTEGER NOT NULL,
    provider_id TEXT NOT NULL,
    model TEXT NOT NULL,
    routing_level INTEGER CHECK (routing_level IN (0, 1, 2)),
    input_tokens INTEGER,
    output_tokens INTEGER,
    total_tokens INTEGER,
    detections TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS request_history_by_chat ON request_history(chat_id);
  CREATE TABLE IF NOT EXISTS pending_incidents (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL
  );
`;

function toChat([id, title, createdAt, lastActivityAt]: ChatRow): Chat {
  return { id, title, createdAt: new Date(createdAt), lastActivityAt: new Date(lastActivityAt) };
}

/**
 * `secure_delete` sobrescribe con ceros el contenido borrado, para que un chat
 * eliminado no siga legible en las páginas libres del fichero.
 */
function applyPragmas(db: Database): void {
  db.run("PRAGMA foreign_keys = ON");
  db.run("PRAGMA secure_delete = ON");
}

/**
 * Único punto de acceso a los chats guardados en local (RNF-07, ADR-003).
 * Guarda los datos en un fichero SQLite que se vuelca a disco tras cada escritura.
 */
export class ChatStore {
  private pendingFlush: Promise<void> = Promise.resolve();

  readonly incidentQueue: IncidentQueue = {
    list: () => {
      const row = this.query<[string]>("SELECT payload FROM pending_incidents WHERE id = 1")[0];
      return row ? readQueuedIncidents(row[0]) : [];
    },
    replace: async (entries) => {
      if (entries.length === 0) this.db.run("DELETE FROM pending_incidents");
      else {
        const payload = JSON.stringify(entries.map(({ credentialType, detectedAt, sessionHash }) =>
          ({ credentialType, detectedAt, sessionHash })));
        this.db.run("INSERT OR REPLACE INTO pending_incidents (id, payload) VALUES (1, ?)", [payload]);
      }
      await this.flush();
    },
  };

  readonly requestHistory: RequestHistoryStore = {
    save: async (entry) => {
      const { id, chatId, sentAt, pair, tokens, detections } = entry;
      const summary = detections
        .filter(({ type, count }) => isRequestDetectionType(type) && isValidDetectionCount(count))
        .map(({ type, count }) => ({ type, count }));
      this.db.run(
        `INSERT INTO request_history
           (id, chat_id, sent_at, provider_id, model, routing_level, input_tokens, output_tokens, total_tokens, detections)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET chat_id = excluded.chat_id, sent_at = excluded.sent_at,
           provider_id = excluded.provider_id, model = excluded.model, routing_level = excluded.routing_level,
           input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens,
           total_tokens = excluded.total_tokens, detections = excluded.detections`,
        [id, chatId, sentAt, pair.providerId, pair.model, pair.level ?? null, tokens.input, tokens.output, tokens.total,
          JSON.stringify(summary)],
      );
      await this.flush();
    },
    list: async (filter) => this.listRequests(filter),
    deleteAll: async () => {
      this.db.run("DELETE FROM request_history");
      await this.flush();
    },
  };

  private listRequests(filter: RequestHistoryFilter = {}): RequestHistoryEntry[] {
    const { providerId, model, hasDetections } = filter;
    return this.query<[string, string, number, string, string, SentPair["level"] | null, number | null,
      number | null, number | null, string]>(
      `SELECT id, chat_id, sent_at, provider_id, model, routing_level, input_tokens, output_tokens, total_tokens, detections
       FROM request_history
       WHERE (? IS NULL OR provider_id = ?) AND (? IS NULL OR model = ?)
         AND (? IS NULL OR (detections <> '[]') = ?)
       ORDER BY sent_at DESC, id ASC`,
      [providerId ?? null, providerId ?? null, model ?? null, model ?? null,
        hasDetections === undefined ? null : Number(hasDetections), Number(hasDetections ?? false)],
    ).map(([id, chatId, sentAt, providerId, model, level, input, output, total, detections]) => ({
      id, chatId, sentAt, pair: { providerId, model, ...(level == null ? {} : { level }) },
      tokens: { input, output, total },
      detections: JSON.parse(detections) as RequestDetectionCount[],
    }));
  }

  private constructor(
    private readonly db: Database,
    private readonly filePath: string,
    private readonly now: () => number,
  ) {}

  static async open(filePath: string, options: ChatStoreOptions = {}): Promise<ChatStore> {
    const SQL = await initSqlJs();
    const existing = await readFile(filePath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return undefined;
      throw error;
    });
    const db = new SQL.Database(existing);
    applyPragmas(db);
    db.exec(SCHEMA);
    const columns = db.exec("PRAGMA table_info(messages)")[0]?.values ?? [];
    if (!columns.some(([, name]) => name === "request_id")) {
      db.run("ALTER TABLE messages ADD COLUMN request_id TEXT");
    }
    if (!columns.some(([, name]) => name === "optimized_content")) {
      db.run("ALTER TABLE messages ADD COLUMN optimized_content TEXT");
    }
    if (!columns.some(([, name]) => name === "optimized")) {
      db.run("ALTER TABLE messages ADD COLUMN optimized INTEGER NOT NULL DEFAULT 0 CHECK (optimized IN (0, 1))");
    }
    for (const [name, type] of [
      ["sent_provider_id", "TEXT"], ["sent_model", "TEXT"], ["routing_level", "INTEGER CHECK (routing_level IN (0, 1, 2))"],
    ] as const) {
      if (!columns.some(([, column]) => column === name)) db.run(`ALTER TABLE messages ADD COLUMN ${name} ${type}`);
    }
    return new ChatStore(db, filePath, options.now ?? Date.now);
  }

  async createChat(input: { title: MaskedText }): Promise<Chat> {
    const now = this.now();
    const chat: Chat = {
      id: randomUUID(),
      title: input.title,
      createdAt: new Date(now),
      lastActivityAt: new Date(now),
    };
    this.db.run("INSERT INTO chats (id, title, created_at, last_activity_at) VALUES (?, ?, ?, ?)", [
      chat.id,
      chat.title,
      now,
      now,
    ]);
    await this.flush();
    return chat;
  }

  async appendMessage(chatId: string, input: NewMessage): Promise<Message> {
    const now = this.now();
    let id: number;
    this.db.run("BEGIN");
    try {
      this.db.run("INSERT INTO messages (chat_id, role, content, created_at, request_id) VALUES (?, ?, ?, ?, ?)", [
        chatId,
        input.role,
        input.content,
        now,
        input.requestId ?? null,
      ]);
      const inserted = this.db.exec("SELECT last_insert_rowid()")[0]?.values[0]?.[0];
      if (typeof inserted !== "number") throw new Error("No se pudo obtener el mensaje guardado.");
      id = inserted;
      this.db.run("UPDATE chats SET last_activity_at = ? WHERE id = ?", [now, chatId]);
      this.db.run("COMMIT");
    } catch (error) {
      this.db.run("ROLLBACK");
      throw error;
    }
    await this.flush();
    const { role, content, requestId } = input;
    return { id, chatId, role, content, createdAt: new Date(now), ...(requestId === undefined ? {} : { requestId }) };
  }

  /**
   * Guarda el resultado de optimizar el mensaje del usuario de una petición: el prompt optimizado,
   * ya enmascarado, o `undefined` si no se optimizó. Sustituye al resultado anterior al reintentar.
   */
  async setOptimization(chatId: string, requestId: string, optimizedContent: MaskedText | undefined): Promise<void> {
    this.db.run(
      "UPDATE messages SET optimized_content = ?, optimized = ? WHERE chat_id = ? AND request_id = ? AND role = 'user'",
      [optimizedContent ?? null, optimizedContent === undefined ? 0 : 1, chatId, requestId],
    );
    await this.flush();
  }

  /**
   * Guarda en el mensaje del usuario de una petición la pareja con la que se envió y, si la eligió el
   * enrutador, el nivel que decidió. Sustituye a la anterior al reintentar.
   */
  async setSentPair(chatId: string, requestId: string, pair: SentPair): Promise<void> {
    this.db.run(
      "UPDATE messages SET sent_provider_id = ?, sent_model = ?, routing_level = ? WHERE chat_id = ? AND request_id = ? AND role = 'user'",
      [pair.providerId, pair.model, pair.level ?? null, chatId, requestId],
    );
    await this.flush();
  }

  getSentPair(chatId: string, requestId: string): SentPair | undefined {
    const [row] = this.query<[string | null, string | null, number | null]>(
      "SELECT sent_provider_id, sent_model, routing_level FROM messages WHERE chat_id = ? AND request_id = ? AND role = 'user'",
      [chatId, requestId],
    );
    if (!row) return undefined;
    const [providerId, model, level] = row;
    if (providerId === null || model === null) return undefined;
    return { providerId, model, ...(level === 0 || level === 1 || level === 2 ? { level } : {}) };
  }

  async renameChat(chatId: string, title: MaskedText): Promise<boolean> {
    this.db.run("UPDATE chats SET title = ? WHERE id = ?", [title, chatId]);
    if (this.db.getRowsModified() === 0) return false;
    await this.flush();
    return true;
  }

  async deleteChat(chatId: string): Promise<void> {
    this.db.run("DELETE FROM chats WHERE id = ?", [chatId]);
    await this.flush();
  }

  listChats(): Chat[] {
    return this.query<ChatRow>(
      "SELECT id, title, created_at, last_activity_at FROM chats ORDER BY last_activity_at DESC, created_at DESC, rowid DESC",
    ).map(toChat);
  }

  getChat(chatId: string): Chat | undefined {
    const [row] = this.query<ChatRow>(
      "SELECT id, title, created_at, last_activity_at FROM chats WHERE id = ?",
      [chatId],
    );
    return row === undefined ? undefined : toChat(row);
  }

  getMessages(chatId: string): Message[] {
    return this.query<[number, string, MessageRole, string, number, string | null, string | null]>(
      "SELECT id, chat_id, role, content, created_at, request_id, optimized_content FROM messages WHERE chat_id = ? ORDER BY id",
      [chatId],
    ).map(([id, messageChatId, role, content, createdAt, requestId, optimizedContent]) => ({
      id,
      chatId: messageChatId,
      role,
      content: content as MaskedText,
      createdAt: new Date(createdAt),
      ...(requestId === null ? {} : { requestId }),
      ...(optimizedContent === null ? {} : { optimizedContent: optimizedContent as MaskedText }),
    }));
  }

  async close(): Promise<void> {
    try {
      await this.flush();
    } finally {
      this.db.close();
    }
  }

  private query<Row extends unknown[]>(sql: string, params: (string | number | null)[] = []): Row[] {
    const statement = this.db.prepare(sql);
    try {
      statement.bind(params);
      const rows: Row[] = [];
      while (statement.step()) rows.push(statement.get() as Row);
      return rows;
    } finally {
      statement.free();
    }
  }

  /**
   * Vuelca la base de datos a disco. Escribe en un fichero temporal y lo
   * renombra, para que un cierre a mitad de escritura no deje el fichero
   * corrupto. Los volcados se encadenan para que no se pisen entre sí.
   */
  private flush(): Promise<void> {
    const snapshot = this.db.export();
    const write = async () => {
      await mkdir(dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      await writeFile(tmp, snapshot);
      await rename(tmp, this.filePath);
    };
    this.pendingFlush = this.pendingFlush.then(write, write);
    return this.pendingFlush;
  }
}
