import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { shareDocumentForOwner } from "@/lib/documents";
import { AppError, toErrorResponse } from "@/lib/errors";

const shareSchema = z.object({
  email: z.string().email("Please enter a valid user email address."),
  permission: z.enum(["viewer", "editor"]).default("editor"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => null);
    const parsed = shareSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid share payload.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const shares = await shareDocumentForOwner(id, user.id, parsed.data);
    return NextResponse.json({ shares }, { status: 201 });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
