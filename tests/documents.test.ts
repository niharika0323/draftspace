import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createSessionForUser,
  deleteSessionToken,
  getUserBySessionToken,
} from "@/lib/auth";
import { ensureDbReady, resetDbForTests } from "@/lib/db";
import {
  createDocument,
  deleteDocumentForUser,
  getDocumentForUser,
  listAccessibleDocuments,
  revokeDocumentShareForOwner,
  shareDocumentForOwner,
  updateDocumentForUser,
} from "@/lib/documents";
import { AppError } from "@/lib/errors";
import type { TiptapDoc } from "@/lib/types";

describe("DraftSpace authorization, sharing, persistence, and sessions", () => {
  let tempDir: string;
  let dbPath: string;

  beforeEach(async () => {
    resetDbForTests();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "draftspace-test-"));
    dbPath = path.join(tempDir, "test.db");
    process.env.TURSO_DATABASE_URL = `file:${dbPath}`;
    await ensureDbReady();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("allows document owners to create, retrieve, rename, edit, and delete documents", async () => {
    const richDoc: TiptapDoc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Quarterly Plan" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Launch v1",
              marks: [{ type: "bold" }],
            },
          ],
        },
      ],
    };

    const created = await createDocument("user-maya", {
      title: "Initial Plan",
      contentJson: richDoc,
    });

    expect(created.role).toBe("owner");
    expect(created.title).toBe("Initial Plan");
    expect(created.contentJson).toEqual(richDoc);

    const updated = await updateDocumentForUser(created.id, "user-maya", {
      title: "Updated Q4 Plan",
      contentJson: {
        ...richDoc,
        content: [
          ...richDoc.content,
          {
            type: "paragraph",
            content: [{ type: "text", text: "Added milestone" }],
          },
        ],
      },
    });

    expect(updated.title).toBe("Updated Q4 Plan");
    expect(updated.contentJson.content).toHaveLength(3);

    const fetched = await getDocumentForUser(created.id, "user-maya");
    expect(fetched.title).toBe("Updated Q4 Plan");
    expect(fetched.contentJson.content[1]?.content?.[0]?.marks).toEqual([
      { type: "bold" },
    ]);

    await deleteDocumentForUser(created.id, "user-maya");
    await expect(
      getDocumentForUser(created.id, "user-maya")
    ).rejects.toMatchObject({ status: 404 });
  });

  it("blocks unauthorized users from reading, editing, sharing, or deleting private documents", async () => {
    const privateDoc = await createDocument("user-maya", {
      title: "Maya Private Notes",
    });

    await expect(
      getDocumentForUser(privateDoc.id, "user-david")
    ).rejects.toThrow(AppError);
    await expect(
      getDocumentForUser(privateDoc.id, "user-david")
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      updateDocumentForUser(privateDoc.id, "user-david", { title: "Hijacked" })
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      shareDocumentForOwner(privateDoc.id, "user-david", {
        email: "david.kim@draftspace.demo",
        permission: "editor",
      })
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      deleteDocumentForUser(privateDoc.id, "user-david")
    ).rejects.toMatchObject({ status: 403 });
  });

  it("grants editor access when shared, blocks share management by editors, and removes access when revoked", async () => {
    const doc = await createDocument("user-maya", {
      title: "Team Spec",
    });

    const shares = await shareDocumentForOwner(doc.id, "user-maya", {
      email: "david.kim@draftspace.demo",
      permission: "editor",
    });
    expect(shares).toHaveLength(1);
    expect(shares[0]?.permission).toBe("editor");

    const davidSharedList = await listAccessibleDocuments("user-david", "shared");
    expect(davidSharedList.some((d) => d.id === doc.id)).toBe(true);

    const editedByDavid = await updateDocumentForUser(doc.id, "user-david", {
      title: "Team Spec (Edited by David)",
    });
    expect(editedByDavid.title).toBe("Team Spec (Edited by David)");
    expect(editedByDavid.role).toBe("editor");

    // Editors cannot manage sharing or delete
    await expect(
      revokeDocumentShareForOwner(doc.id, "user-david", "user-david")
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      deleteDocumentForUser(doc.id, "user-david")
    ).rejects.toMatchObject({ status: 403 });

    // Owner revokes access
    const afterRevoke = await revokeDocumentShareForOwner(
      doc.id,
      "user-maya",
      "user-david"
    );
    expect(afterRevoke).toHaveLength(0);

    await expect(
      getDocumentForUser(doc.id, "user-david")
    ).rejects.toMatchObject({ status: 403 });
  });

  it("enforces read-only viewer permissions on backend updates", async () => {
    const doc = await createDocument("user-maya", {
      title: "Board Summary",
    });

    await shareDocumentForOwner(doc.id, "user-maya", {
      email: "david.kim@draftspace.demo",
      permission: "viewer",
    });

    const davidView = await getDocumentForUser(doc.id, "user-david");
    expect(davidView.role).toBe("viewer");

    await expect(
      updateDocumentForUser(doc.id, "user-david", {
        title: "Unauthorized Edit",
      })
    ).rejects.toMatchObject({ status: 403 });
  });

  it("validates server-side session tokens and rejects bogus or revoked tokens", async () => {
    expect(await getUserBySessionToken(undefined)).toBeNull();
    expect(await getUserBySessionToken("not-a-valid-token")).toBeNull();

    const { token } = await createSessionForUser("user-maya");
    const user = await getUserBySessionToken(token);
    expect(user?.email).toBe("maya.patel@draftspace.demo");

    await deleteSessionToken(token);
    expect(await getUserBySessionToken(token)).toBeNull();
  });
});
