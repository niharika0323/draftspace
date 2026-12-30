import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  decryptText,
  encryptText,
  isEncryptedPayload,
  resetEncryptionKeyCacheForTests,
} from "@/lib/crypto";
import { ensureDbReady, getDbClient, resetDbForTests } from "@/lib/db";
import {
  createDocument,
  getDocumentAuditLogsForOwner,
  getDocumentForUser,
  revokeDocumentShareForOwner,
  shareDocumentForOwner,
  updateDocumentForUser,
} from "@/lib/documents";

describe("AES-256-GCM encryption at rest and audit logging", () => {
  let tempDir: string;

  beforeEach(async () => {
    resetDbForTests();
    resetEncryptionKeyCacheForTests();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "draftspace-sec-"));
    process.env.TURSO_DATABASE_URL = `file:${path.join(tempDir, "sec.db")}`;
    process.env.ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    await ensureDbReady();
  });

  afterEach(() => {
    resetDbForTests();
    resetEncryptionKeyCacheForTests();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("encrypts and decrypts payloads with unique IVs and rejects tampered ciphertext", () => {
    const secret = "Confidential roadmap launch plan";
    const first = encryptText(secret);
    const second = encryptText(secret);

    expect(isEncryptedPayload(first)).toBe(true);
    expect(first).not.toContain(secret);
    expect(first).not.toBe(second); // Random IV per encryption
    expect(decryptText(first)).toBe(secret);
    expect(decryptText(second)).toBe(secret);

    // Tamper with ciphertext
    const tampered = `${first.slice(0, -2)}${first.endsWith("00") ? "ff" : "00"}`;
    expect(() => decryptText(tampered)).toThrow();
  });

  it("stores document body and plain-text index encrypted in LibSQL", async () => {
    const secretPhrase = "TOP-SECRET-PROJECT-ORION-99";
    const doc = await createDocument("user-maya", {
      title: "Encrypted Test",
      contentJson: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: secretPhrase }],
          },
        ],
      },
    });

    expect(doc.encryptedAtRest).toBe(true);

    const db = getDbClient();
    const raw = await db.execute({
      sql: `SELECT content_json, content_text FROM documents WHERE id = ?`,
      args: [doc.id],
    });
    const storedJson = String(raw.rows[0]?.content_json);
    const storedText = String(raw.rows[0]?.content_text);

    expect(isEncryptedPayload(storedJson)).toBe(true);
    expect(isEncryptedPayload(storedText)).toBe(true);
    expect(storedJson).not.toContain(secretPhrase);
    expect(storedText).not.toContain(secretPhrase);

    // Authorized read decrypts transparently
    const decrypted = await getDocumentForUser(doc.id, "user-maya");
    expect(decrypted.contentJson.content[0]?.content?.[0]?.text).toBe(
      secretPhrase
    );
  });

  it("records audit logs for document actions and restricts viewing to owner", async () => {
    const doc = await createDocument("user-maya", { title: "Audit Demo" });
    await updateDocumentForUser(doc.id, "user-maya", { title: "Audit Demo v2" });
    await shareDocumentForOwner(doc.id, "user-maya", {
      email: "david.kim@draftspace.demo",
      permission: "viewer",
    });

    // Denied edit by viewer gets logged
    await expect(
      updateDocumentForUser(doc.id, "user-david", { title: "Nope" })
    ).rejects.toMatchObject({ status: 403 });

    // Non-owner cannot view logs
    await expect(
      getDocumentAuditLogsForOwner(doc.id, "user-david")
    ).rejects.toMatchObject({ status: 403 });

    await revokeDocumentShareForOwner(doc.id, "user-maya", "user-david");

    const logs = await getDocumentAuditLogsForOwner(doc.id, "user-maya");
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("DOC_CREATED");
    expect(actions).toContain("DOC_UPDATED");
    expect(actions).toContain("DOC_SHARED");
    expect(actions).toContain("ACCESS_DENIED");
    expect(actions).toContain("DOC_SHARE_REVOKED");
  });
});
