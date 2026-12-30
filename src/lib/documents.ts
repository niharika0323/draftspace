import crypto from "crypto";
import { listAuditLogsForDocument, logAuditEvent } from "@/lib/audit";
import { findUserByEmail } from "@/lib/auth";
import { decryptText, encryptText, isEncryptedPayload } from "@/lib/crypto";
import { ensureDbReady } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  buildExcerpt,
  createEmptyDoc,
  extractPlainText,
  isValidTiptapDoc,
  parseStoredTiptapDoc,
} from "@/lib/tiptap";
import type {
  AuditLogView,
  DocumentDetail,
  DocumentFilter,
  DocumentRole,
  DocumentSummary,
  ShareEntry,
  SharePermission,
  TiptapDoc,
} from "@/lib/types";

function mapRole(
  ownerId: string,
  actingUserId: string,
  sharedPermission: string | null | undefined
): DocumentRole | null {
  if (ownerId === actingUserId) return "owner";
  if (sharedPermission === "editor" || sharedPermission === "viewer") {
    return sharedPermission;
  }
  return null;
}

function safeDecryptText(raw: string): string {
  try {
    return decryptText(raw);
  } catch (err) {
    console.error("[DraftSpace] Failed to decrypt document text:", err);
    return "";
  }
}

export async function listAccessibleDocuments(
  userId: string,
  filter: DocumentFilter = "all",
  query = ""
): Promise<DocumentSummary[]> {
  const db = await ensureDbReady();
  const normalizedQuery = query.trim().toLowerCase();

  let whereClause = `(d.owner_id = ? OR ds_me.user_id = ?)`;
  const args: (string | number)[] = [userId, userId, userId];

  if (filter === "mine") {
    whereClause = `d.owner_id = ?`;
    args.length = 0;
    args.push(userId, userId);
  } else if (filter === "shared") {
    whereClause = `ds_me.user_id = ? AND d.owner_id != ?`;
    args.length = 0;
    args.push(userId, userId, userId);
  }

  const res = await db.execute({
    sql: `
      SELECT
        d.id,
        d.title,
        d.content_text,
        d.owner_id,
        d.created_at,
        d.updated_at,
        u.name AS owner_name,
        u.email AS owner_email,
        u.avatar_initials AS owner_initials,
        ds_me.permission AS my_permission,
        (SELECT COUNT(*) FROM document_shares s WHERE s.document_id = d.id) AS share_count
      FROM documents d
      INNER JOIN users u ON u.id = d.owner_id
      LEFT JOIN document_shares ds_me
        ON ds_me.document_id = d.id AND ds_me.user_id = ?
      WHERE ${whereClause}
      ORDER BY d.updated_at DESC
    `,
    args,
  });

  const mapped = res.rows.map((raw) => {
    const row = raw as Record<string, unknown>;
    const ownerId = String(row.owner_id);
    const title = String(row.title);
    const plainText = safeDecryptText(String(row.content_text ?? ""));
    const role =
      mapRole(
        ownerId,
        userId,
        row.my_permission ? String(row.my_permission) : null
      ) ?? "viewer";

    return {
      plainText,
      summary: {
        id: String(row.id),
        title,
        excerpt: buildExcerpt(plainText),
        ownerId,
        ownerName: String(row.owner_name),
        ownerEmail: String(row.owner_email),
        ownerInitials: String(row.owner_initials),
        role,
        shareCount: Number(row.share_count ?? 0),
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      } satisfies DocumentSummary,
    };
  });

  // Search against title and decrypted body text in memory so DB stores zero plaintext bodies
  if (!normalizedQuery) {
    return mapped.map((item) => item.summary);
  }

  return mapped
    .filter(
      (item) =>
        item.summary.title.toLowerCase().includes(normalizedQuery) ||
        item.plainText.toLowerCase().includes(normalizedQuery)
    )
    .map((item) => item.summary);
}

export async function createDocument(
  ownerId: string,
  input: { title?: string; contentJson?: TiptapDoc; source?: "manual" | "import" } = {}
): Promise<DocumentDetail> {
  const db = await ensureDbReady();
  const id = `doc-${crypto.randomUUID()}`;
  const title = (input.title?.trim() || "Untitled Document").slice(0, 160);
  const contentJson =
    input.contentJson && isValidTiptapDoc(input.contentJson)
      ? input.contentJson
      : createEmptyDoc();
  const encryptedJson = encryptText(JSON.stringify(contentJson));
  const encryptedText = encryptText(extractPlainText(contentJson));
  const now = new Date().toISOString();

  await db.execute({
    sql: `
      INSERT INTO documents (id, title, content_json, content_text, owner_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    args: [id, title, encryptedJson, encryptedText, ownerId, now, now],
  });

  await logAuditEvent({
    userId: ownerId,
    documentId: id,
    action: input.source === "import" ? "DOC_IMPORTED" : "DOC_CREATED",
    details: { title, encryptedAtRest: true },
  });

  return getDocumentForUser(id, ownerId);
}

export async function listDocumentShares(documentId: string): Promise<ShareEntry[]> {
  const db = await ensureDbReady();
  const res = await db.execute({
    sql: `
      SELECT
        s.id,
        s.document_id,
        s.user_id,
        s.permission,
        s.created_at,
        u.name AS user_name,
        u.email AS user_email,
        u.title AS user_title,
        u.avatar_initials
      FROM document_shares s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.document_id = ?
      ORDER BY s.created_at ASC
    `,
    args: [documentId],
  });

  return res.rows.map((raw) => {
    const row = raw as Record<string, unknown>;
    return {
      id: String(row.id),
      documentId: String(row.document_id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      userEmail: String(row.user_email),
      userTitle: String(row.user_title ?? ""),
      avatarInitials: String(row.avatar_initials ?? ""),
      permission: row.permission === "editor" ? "editor" : "viewer",
      createdAt: String(row.created_at),
    };
  });
}

export async function getDocumentForUser(
  documentId: string,
  userId: string
): Promise<DocumentDetail> {
  const db = await ensureDbReady();
  const res = await db.execute({
    sql: `
      SELECT
        d.id,
        d.title,
        d.content_json,
        d.content_text,
        d.owner_id,
        d.created_at,
        d.updated_at,
        u.name AS owner_name,
        u.email AS owner_email,
        u.avatar_initials AS owner_initials,
        ds.permission AS my_permission,
        (SELECT COUNT(*) FROM document_shares s WHERE s.document_id = d.id) AS share_count
      FROM documents d
      INNER JOIN users u ON u.id = d.owner_id
      LEFT JOIN document_shares ds
        ON ds.document_id = d.id AND ds.user_id = ?
      WHERE d.id = ?
      LIMIT 1
    `,
    args: [userId, documentId],
  });

  if (res.rows.length === 0) {
    throw new AppError("Document not found.", 404, "NOT_FOUND");
  }

  const row = res.rows[0] as Record<string, unknown>;
  const ownerId = String(row.owner_id);
  const role = mapRole(
    ownerId,
    userId,
    row.my_permission ? String(row.my_permission) : null
  );

  if (!role) {
    await logAuditEvent({
      userId,
      documentId,
      action: "ACCESS_DENIED",
      details: { reason: "No ownership or share record" },
    });
    throw new AppError("You do not have access to this document.", 403, "FORBIDDEN");
  }

  const rawContentJson = String(row.content_json);
  const encryptedAtRest = isEncryptedPayload(rawContentJson);
  const decryptedJson = safeDecryptText(rawContentJson);
  const decryptedText = safeDecryptText(String(row.content_text ?? ""));
  const shares = role === "owner" ? await listDocumentShares(documentId) : [];

  return {
    id: String(row.id),
    title: String(row.title),
    excerpt: buildExcerpt(decryptedText),
    ownerId,
    ownerName: String(row.owner_name),
    ownerEmail: String(row.owner_email),
    ownerInitials: String(row.owner_initials),
    role,
    shareCount: Number(row.share_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    contentJson: parseStoredTiptapDoc(decryptedJson),
    shares,
    encryptedAtRest,
  };
}

export async function updateDocumentForUser(
  documentId: string,
  userId: string,
  input: { title?: string; contentJson?: TiptapDoc }
): Promise<DocumentDetail> {
  const existing = await getDocumentForUser(documentId, userId);

  if (existing.role === "viewer") {
    await logAuditEvent({
      userId,
      documentId,
      action: "ACCESS_DENIED",
      details: { reason: "Viewer attempted to modify document" },
    });
    throw new AppError(
      "You have view-only access to this document.",
      403,
      "FORBIDDEN"
    );
  }

  const nextTitle =
    typeof input.title === "string"
      ? (input.title.trim() || "Untitled Document").slice(0, 160)
      : existing.title;

  let nextContentJson = existing.contentJson;
  if (input.contentJson !== undefined) {
    if (!isValidTiptapDoc(input.contentJson)) {
      throw new AppError("Invalid document content format.", 400, "INVALID_CONTENT");
    }
    nextContentJson = input.contentJson;
  }

  const plainText = extractPlainText(nextContentJson);
  const encryptedJson = encryptText(JSON.stringify(nextContentJson));
  const encryptedText = encryptText(plainText);
  const now = new Date().toISOString();

  const db = await ensureDbReady();
  await db.execute({
    sql: `
      UPDATE documents
      SET title = ?, content_json = ?, content_text = ?, updated_at = ?
      WHERE id = ?
    `,
    args: [nextTitle, encryptedJson, encryptedText, now, documentId],
  });

  await logAuditEvent({
    userId,
    documentId,
    action: "DOC_UPDATED",
    details: {
      titleChanged: nextTitle !== existing.title,
      contentChanged: input.contentJson !== undefined,
    },
  });

  // Return updated document directly to avoid a redundant round-trip to Turso
  return {
    ...existing,
    title: nextTitle,
    excerpt: buildExcerpt(plainText),
    contentJson: nextContentJson,
    updatedAt: now,
    encryptedAtRest: true,
  };
}

export async function deleteDocumentForUser(
  documentId: string,
  userId: string
): Promise<void> {
  const existing = await getDocumentForUser(documentId, userId);
  if (existing.role !== "owner") {
    await logAuditEvent({
      userId,
      documentId,
      action: "ACCESS_DENIED",
      details: { reason: "Non-owner attempted to delete document" },
    });
    throw new AppError("Only the document owner can delete this document.", 403, "FORBIDDEN");
  }

  const db = await ensureDbReady();
  await db.execute({
    sql: `DELETE FROM documents WHERE id = ?`,
    args: [documentId],
  });

  await logAuditEvent({
    userId,
    documentId,
    action: "DOC_DELETED",
    details: { title: existing.title },
  });
}

export async function shareDocumentForOwner(
  documentId: string,
  actingUserId: string,
  input: { email: string; permission: SharePermission }
): Promise<ShareEntry[]> {
  const existing = await getDocumentForUser(documentId, actingUserId);
  if (existing.role !== "owner") {
    await logAuditEvent({
      userId: actingUserId,
      documentId,
      action: "ACCESS_DENIED",
      details: { reason: "Non-owner attempted to share document" },
    });
    throw new AppError(
      "Only the document owner can manage sharing.",
      403,
      "FORBIDDEN"
    );
  }

  const targetUser = await findUserByEmail(input.email);
  if (!targetUser) {
    throw new AppError(
      "No registered user found with that email address.",
      404,
      "USER_NOT_FOUND"
    );
  }

  if (targetUser.id === actingUserId) {
    throw new AppError(
      "You already own this document.",
      400,
      "INVALID_SHARE_TARGET"
    );
  }

  const db = await ensureDbReady();
  const now = new Date().toISOString();
  const shareId = `share-${crypto.randomUUID()}`;

  await db.execute({
    sql: `
      INSERT INTO document_shares (id, document_id, user_id, permission, created_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(document_id, user_id)
      DO UPDATE SET permission = excluded.permission
    `,
    args: [shareId, documentId, targetUser.id, input.permission, now],
  });

  const [, shares] = await Promise.all([
    logAuditEvent({
      userId: actingUserId,
      documentId,
      action: "DOC_SHARED",
      details: { targetEmail: targetUser.email, permission: input.permission },
    }),
    listDocumentShares(documentId),
  ]);

  return shares;
}

export async function revokeDocumentShareForOwner(
  documentId: string,
  actingUserId: string,
  targetUserId: string
): Promise<ShareEntry[]> {
  const existing = await getDocumentForUser(documentId, actingUserId);
  if (existing.role !== "owner") {
    await logAuditEvent({
      userId: actingUserId,
      documentId,
      action: "ACCESS_DENIED",
      details: { reason: "Non-owner attempted to revoke share" },
    });
    throw new AppError(
      "Only the document owner can revoke sharing.",
      403,
      "FORBIDDEN"
    );
  }

  const db = await ensureDbReady();
  await db.execute({
    sql: `DELETE FROM document_shares WHERE document_id = ? AND user_id = ?`,
    args: [documentId, targetUserId],
  });

  // Run audit log write and share list fetch in parallel to cut Turso latency
  const [, shares] = await Promise.all([
    logAuditEvent({
      userId: actingUserId,
      documentId,
      action: "DOC_SHARE_REVOKED",
      details: { targetUserId },
    }),
    listDocumentShares(documentId),
  ]);

  return shares;
}

export async function getDocumentAuditLogsForOwner(
  documentId: string,
  actingUserId: string
): Promise<AuditLogView[]> {
  const existing = await getDocumentForUser(documentId, actingUserId);
  if (existing.role !== "owner") {
    throw new AppError(
      "Only the document owner can view document activity logs.",
      403,
      "FORBIDDEN"
    );
  }
  return listAuditLogsForDocument(documentId, 50);
}
