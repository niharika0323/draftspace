import { NextResponse } from "next/server";
import { logAuditEvent } from "@/lib/audit";
import { requireSessionUser } from "@/lib/auth";
import { createDocument } from "@/lib/documents";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  markdownToTiptapDoc,
  MAX_IMPORT_BYTES,
  textToTiptapDoc,
  validateImportFileMeta,
} from "@/lib/tiptap";

// Allow a small multipart boundary overhead above the 1 MB file limit
const MAX_REQUEST_BYTES = MAX_IMPORT_BYTES + 64 * 1024;

export async function POST(request: Request) {
  let actingUserId: string | null = null;
  let actingUserEmail: string | null = null;

  try {
    const user = await requireSessionUser();
    actingUserId = user.id;
    actingUserEmail = user.email;

    // Reject oversized uploads BEFORE buffering multipart form data into memory
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
        await logAuditEvent({
          userId: actingUserId,
          userEmail: actingUserEmail,
          action: "IMPORT_REJECTED",
          details: { reason: "Content-Length exceeds limit", contentLength },
        });
        throw new AppError(
          "File exceeds the 1 MB maximum size limit.",
          413,
          "PAYLOAD_TOO_LARGE"
        );
      }
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new AppError(
        "Please select a .txt or .md file to import.",
        400,
        "MISSING_FILE"
      );
    }

    let meta: { extension: ".txt" | ".md"; title: string };
    try {
      meta = validateImportFileMeta(file.name, file.size);
    } catch (err) {
      await logAuditEvent({
        userId: actingUserId,
        userEmail: actingUserEmail,
        action: "IMPORT_REJECTED",
        details: { fileName: file.name, size: file.size },
      });
      throw new AppError(
        err instanceof Error ? err.message : "Invalid file.",
        400,
        "INVALID_FILE"
      );
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    // Reject obvious binary files containing null bytes
    for (let i = 0; i < Math.min(bytes.length, 4096); i += 1) {
      if (bytes[i] === 0) {
        await logAuditEvent({
          userId: actingUserId,
          userEmail: actingUserEmail,
          action: "IMPORT_REJECTED",
          details: { fileName: file.name, reason: "Binary content detected" },
        });
        throw new AppError(
          "The uploaded file does not appear to be valid plain text or Markdown.",
          400,
          "INVALID_FILE_CONTENT"
        );
      }
    }

    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (!text.trim()) {
      throw new AppError(
        "The selected file contains no readable text.",
        400,
        "EMPTY_FILE"
      );
    }

    const contentJson =
      meta.extension === ".md"
        ? markdownToTiptapDoc(text)
        : textToTiptapDoc(text);

    const document = await createDocument(user.id, {
      title: meta.title,
      contentJson,
      source: "import",
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
