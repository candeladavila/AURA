import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import initSqlJs, { type Database } from "sql.js";

/**
 * Texto de un prompt o una respuesta ya enmascarado: los secretos se han
 * sustituido por marcadores. Solo el módulo de enmascarado debería producirlo;
 * el store no acepta texto sin enmascarar (RNF-01, ADR-003, ADR-005).
 */
export type MaskedText = string & { readonly __brand: "MaskedText" };

export type MessageRole = "user" | "assistant";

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
}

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
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS messages_by_chat ON messages(chat_id, id);
`;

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

  async appendMessage(chatId: string, input: { role: MessageRole; content: MaskedText }): Promise<Message> {
    const now = this.now();
    let id: number;
    this.db.run("BEGIN");
    try {
      this.db.run("INSERT INTO messages (chat_id, role, content, created_at) VALUES (?, ?, ?, ?)", [
        chatId,
        input.role,
        input.content,
        now,
      ]);
      id = this.db.exec("SELECT last_insert_rowid()")[0].values[0][0] as number;
      this.db.run("UPDATE chats SET last_activity_at = ? WHERE id = ?", [now, chatId]);
      this.db.run("COMMIT");
    } catch (error) {
      this.db.run("ROLLBACK");
      throw error;
    }
    await this.flush();
    return { id, chatId, role: input.role, content: input.content, createdAt: new Date(now) };
  }

  async deleteChat(chatId: string): Promise<void> {
    this.db.run("DELETE FROM chats WHERE id = ?", [chatId]);
    await this.flush();
  }

  listChats(): Chat[] {
    return this.query<[string, MaskedText, number, number]>(
      "SELECT id, title, created_at, last_activity_at FROM chats ORDER BY last_activity_at DESC, created_at DESC, rowid DESC",
    ).map(([id, title, createdAt, lastActivityAt]) => ({
      id,
      title,
      createdAt: new Date(createdAt),
      lastActivityAt: new Date(lastActivityAt),
    }));
  }

  getMessages(chatId: string): Message[] {
    return this.query<[number, string, MessageRole, string, number]>(
      "SELECT id, chat_id, role, content, created_at FROM messages WHERE chat_id = ? ORDER BY id",
      [chatId],
    ).map(([id, messageChatId, role, content, createdAt]) => ({
      id,
      chatId: messageChatId,
      role,
      content: content as MaskedText,
      createdAt: new Date(createdAt),
    }));
  }

  async close(): Promise<void> {
    try {
      await this.flush();
    } finally {
      this.db.close();
    }
  }

  private query<Row extends unknown[]>(sql: string, params: (string | number)[] = []): Row[] {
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
