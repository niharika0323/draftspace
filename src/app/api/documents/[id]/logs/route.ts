import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { getDocumentAuditLogsForOwner } from "@/lib/documents";
import { toErrorResponse } from "@/lib/errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const logs = await getDocumentAuditLogsForOwner(id, user.id);
    return NextResponse.json({ logs });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
