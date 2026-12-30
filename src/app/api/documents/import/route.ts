import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { logAuditEvent } from "@/lib/audit";
import { requireSessionUser } from "@/lib/auth";
import { createDocument } from "@/lib/documents";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  htmlToTiptapDoc,
  markdownToTiptapDoc,
  MAX_IMPORT_BYTES,
  textToTiptapDoc,
  validateImportFileMeta,
} from "@/lib/tiptap";
import type { TiptapDoc } from "@/lib/types";

// Allow a small multipart boundary overhead above the 1 MB file limit
const MAX_REQUEST_BYTES = MAX_IMPORT_BYTES + 64 * 1024;

function hasZipMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 && // P
    bytes[1] === 0x4b && // K
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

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
        "Please select a .txt, .md, or .docx file to import.",
        400,
        "MISSING_FILE"
      );
    }

    let meta: { extension: ".txt" | ".md" | ".docx"; title: string };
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

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let contentJson: TiptapDoc;

    if (meta.extension === ".docx") {
      // .docx files are ZIP archives — verify PK magic header instead of null-byte text check
      if (!hasZipMagicBytes(bytes)) {
        await logAuditEvent({
          userId: actingUserId,
          userEmail: actingUserEmail,
          action: "IMPORT_REJECTED",
          details: { fileName: file.name, reason: "Invalid DOCX header" },
        });
        throw new AppError(
          "The uploaded file is not a valid .docx document.",
          400,
          "INVALID_FILE_CONTENT"
        );
      }

      try {
        const result = await mammoth.convertToHtml({
          buffer: Buffer.from(arrayBuffer),
        });
        if (!result.value || !result.value.replace(/<[^>]+>/g, "").trim()) {
          throw new AppError(
            "The .docx file contains no readable text.",
            400,
            "EMPTY_FILE"
          );
        }
        contentJson = htmlToTiptapDoc(result.value);
      } catch (err) {
        if (err instanceof AppError) throw err;
        await logAuditEvent({
          userId: actingUserId,
          userEmail: actingUserEmail,
          action: "IMPORT_REJECTED",
          details: { fileName: file.name, reason: "DOCX parse failure" },
        });
        throw new AppError(
          "Unable to parse the uploaded .docx file. Please check that it is not corrupted or password-protected.",
          400,
          "INVALID_DOCX"
        );
      }
    } else {
      // Reject obvious binary files containing null bytes for .txt and .md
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

      contentJson =
        meta.extension === ".md"
          ? markdownToTiptapDoc(text)
          : textToTiptapDoc(text);
    }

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
