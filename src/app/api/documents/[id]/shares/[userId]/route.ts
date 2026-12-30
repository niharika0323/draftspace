import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { revokeDocumentShareForOwner } from "@/lib/documents";
import { toErrorResponse } from "@/lib/errors";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; userId: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id, userId } = await context.params;
    const shares = await revokeDocumentShareForOwner(id, user.id, userId);
    return NextResponse.json({ shares });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
