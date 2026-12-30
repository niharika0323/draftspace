import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { createDocument, listAccessibleDocuments } from "@/lib/documents";
import { AppError, toErrorResponse } from "@/lib/errors";
import { isValidTiptapDoc } from "@/lib/tiptap";
import type { DocumentFilter, TiptapDoc } from "@/lib/types";

const createDocumentSchema = z.object({
  title: z.string().max(160).optional(),
  contentJson: z.unknown().optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireSessionUser();
    const { searchParams } = new URL(request.url);
    const filterParam = searchParams.get("filter") ?? "all";
    const query = searchParams.get("q") ?? "";

    const filter: DocumentFilter =
      filterParam === "mine" || filterParam === "shared" ? filterParam : "all";

    const documents = await listAccessibleDocuments(user.id, filter, query);
    return NextResponse.json({ documents });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const rawBody = await request.json().catch(() => ({}));
    const parsed = createDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid document payload.",
        400,
        "VALIDATION_ERROR"
      );
    }

    let contentJson: TiptapDoc | undefined;
    if (parsed.data.contentJson !== undefined) {
      if (!isValidTiptapDoc(parsed.data.contentJson)) {
        throw new AppError("Invalid Tiptap JSON content.", 400, "INVALID_CONTENT");
      }
      contentJson = parsed.data.contentJson;
    }

    const document = await createDocument(user.id, {
      title: parsed.data.title,
      contentJson,
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
