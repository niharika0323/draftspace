import { NextResponse } from "next/server";
import { logAuditEvent } from "@/lib/audit";
import { requireSessionUser } from "@/lib/auth";
import { getDocumentForUser } from "@/lib/documents";
import { toErrorResponse } from "@/lib/errors";
import { extractPlainText, tiptapDocToMarkdown } from "@/lib/tiptap";

function sanitizeFilename(title: string): string {
  const cleaned = title
    .replace(/[^a-zA-Z0-9-_ ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
  return cleaned || "document";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "txt" ? "txt" : "md";

    const doc = await getDocumentForUser(id, user.id);
    const baseName = sanitizeFilename(doc.title);

    await logAuditEvent({
      userId: user.id,
      userEmail: user.email,
      documentId: doc.id,
      action: "DOC_EXPORTED",
      details: { format },
    });

    if (format === "txt") {
      const body = `${doc.title}\n\n${extractPlainText(doc.contentJson)}\n`;
      return new NextResponse(body, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${baseName}.txt"`,
        },
      });
    }

    const body = tiptapDocToMarkdown(doc.contentJson);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.md"`,
      },
    });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
