import { NextResponse } from "next/server";
import { listDemoUsers } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const users = await listDemoUsers();
    return NextResponse.json({ users });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
