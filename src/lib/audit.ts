import crypto from "crypto";
import { ensureDbReady } from "@/lib/db";

export type AuditAction =
  | "AUTH_LOGIN"
  | "AUTH_LOGOUT"
  | "DOC_CREATED"
  | "DOC_UPDATED"
  | "DOC_DELETED"
  | "DOC_IMPORTED"
  | "DOC_EXPORTED"
  | "DOC_SHARED"
  | "DOC_SHARE_REVOKED"
  | "ACCESS_DENIED"
  | "IMPORT_REJECTED";

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  userEmail: string | null;
  documentId: string | null;
  action: AuditAction;
  details: string;
  createdAt: string;
}

export async function logAuditEvent(input: {
  userId?: string | null;
  userEmail?: string | null;
  documentId?: string | null;
  action: AuditAction;
  details?: Record<string, unknown>;
}): Promise<void> {
  const createdAt = new Date().toISOString();
  const detailsJson = JSON.stringify(input.details ?? {});

  // Structured server log for Vercel / stdout observability
  console.info(
    JSON.stringify({
      service: "draftspace",
      level: input.action === "ACCESS_DENIED" || input.action === "IMPORT_REJECTED" ? "warn" : "info",
      event: input.action,
      userId: input.userId ?? null,
      documentId: input.documentId ?? null,
      timestamp: createdAt,
      details: input.details ?? {},
    })
  );

  try {
    const db = await ensureDbReady();
    await db.execute({
      sql: `
        INSERT INTO audit_logs (id, user_id, user_email, document_id, action, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        `log-${crypto.randomUUID()}`,
        input.userId ?? null,
        input.userEmail ?? null,
        input.documentId ?? null,
        input.action,
        detailsJson,
        createdAt,
      ],
    });
  } catch (err) {
    // Logging should never break the primary user action
    console.error("[DraftSpace Audit Log Write Failed]", err);
  }
}

export async function listAuditLogsForDocument(
  documentId: string,
  limit = 50
): Promise<AuditLogEntry[]> {
  const db = await ensureDbReady();
  const safeLimit = Math.min(Math.max(limit, 1), 100);

  const res = await db.execute({
    sql: `
      SELECT id, user_id, user_email, document_id, action, details, created_at
      FROM audit_logs
      WHERE document_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `,
    args: [documentId, safeLimit],
  });

  return res.rows.map((raw) => {
    const row = raw as Record<string, unknown>;
    return {
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      userEmail: row.user_email ? String(row.user_email) : null,
      documentId: row.document_id ? String(row.document_id) : null,
      action: String(row.action) as AuditAction,
      details: String(row.details ?? "{}"),
      createdAt: String(row.created_at),
    };
  });
}
