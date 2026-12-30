import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import {
  deleteDocumentForUser,
  getDocumentForUser,
  updateDocumentForUser,
} from "@/lib/documents";
import { AppError, toErrorResponse } from "@/lib/errors";
import { isValidTiptapDoc } from "@/lib/tiptap";
import type { TiptapDoc } from "@/lib/types";

const updateDocumentSchema = z
  .object({
    title: z.string().max(160).optional(),
    contentJson: z.unknown().optional(),
  })
  .refine((val) => val.title !== undefined || val.contentJson !== undefined, {
    message: "Provide at least a title or content to update.",
  });

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const document = await getDocumentForUser(id, user.id);
    return NextResponse.json({ document });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => null);
    const parsed = updateDocumentSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid update payload.",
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

    const document = await updateDocumentForUser(id, user.id, {
      title: parsed.data.title,
      contentJson,
    });
    return NextResponse.json({ document });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    await deleteDocumentForUser(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
