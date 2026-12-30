import { createClient, type Client } from "@libsql/client";
import { encryptText } from "@/lib/crypto";
import { SEED_DOCUMENTS, SEED_USERS } from "@/lib/seed-data";
import { extractPlainText } from "@/lib/tiptap";

let clientInstance: Client | null = null;
let initPromise: Promise<void> | null = null;

function getDbConfig() {
  const url = process.env.TURSO_DATABASE_URL || "file:./draftspace.db";
  const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
  return { url, authToken };
}

export function getDbClient(): Client {
  if (!clientInstance) {
    const { url, authToken } = getDbConfig();
    clientInstance = createClient({ url, authToken });
  }
  return clientInstance;
}

export async function initializeSchema(client: Client): Promise<void> {
  await client.execute("PRAGMA foreign_keys = ON;");

  await client.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL DEFAULT '',
      avatar_initials TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      content_text TEXT NOT NULL DEFAULT '',
      owner_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS document_shares (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      permission TEXT NOT NULL CHECK (permission IN ('viewer', 'editor')),
      created_at TEXT NOT NULL,
      UNIQUE (document_id, user_id),
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_documents_owner_id ON documents(owner_id);
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_document_shares_user_id ON document_shares(user_id);
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_email TEXT,
      document_id TEXT,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_audit_logs_document_id ON audit_logs(document_id, created_at DESC);
  `);
}

export async function seedDatabase(client: Client): Promise<void> {
  const now = new Date().toISOString();

  for (const user of SEED_USERS) {
    await client.execute({
      sql: `
        INSERT OR IGNORE INTO users (id, name, email, title, avatar_initials, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [user.id, user.name, user.email, user.title, user.avatarInitials, now],
    });
  }

  for (const doc of SEED_DOCUMENTS) {
    const encryptedJson = encryptText(JSON.stringify(doc.contentJson));
    const encryptedText = encryptText(extractPlainText(doc.contentJson));

    const existing = await client.execute({
      sql: `SELECT id FROM documents WHERE id = ?`,
      args: [doc.id],
    });

    if (existing.rows.length === 0) {
      await client.execute({
        sql: `
          INSERT INTO documents (id, title, content_json, content_text, owner_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        args: [doc.id, doc.title, encryptedJson, encryptedText, doc.ownerId, now, now],
      });

      for (const share of doc.shares) {
        const shareId = `share-${doc.id}-${share.userId}`;
        await client.execute({
          sql: `
            INSERT OR IGNORE INTO document_shares (id, document_id, user_id, permission, created_at)
            VALUES (?, ?, ?, ?, ?)
          `,
          args: [shareId, doc.id, share.userId, share.permission, now],
        });
      }
    }
  }
}

export async function ensureDbReady(): Promise<Client> {
  const client = getDbClient();
  if (!initPromise) {
    initPromise = (async () => {
      await initializeSchema(client);
      await seedDatabase(client);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return client;
}

export function resetDbForTests(): void {
  if (clientInstance) {
    clientInstance.close();
  }
  clientInstance = null;
  initPromise = null;
}
