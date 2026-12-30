import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit";
import {
  clearSessionCookie,
  createSessionForUser,
  deleteSessionToken,
  findUserByEmail,
  getSessionUser,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from "@/lib/auth";
import { AppError, toErrorResponse } from "@/lib/errors";

const createSessionSchema = z.object({
  email: z.string().email("Please provide a valid demo account email."),
});

export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({ user });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = createSessionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid request body.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const user = await findUserByEmail(parsed.data.email);
    if (!user) {
      throw new AppError("Demo account not found.", 404, "USER_NOT_FOUND");
    }

    // Run old-session cleanup, new-session creation, and audit logging in parallel
    const cookieStore = await cookies();
    const existingToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    const [{ token, expiresAt }] = await Promise.all([
      createSessionForUser(user.id),
      existingToken ? deleteSessionToken(existingToken) : Promise.resolve(),
      logAuditEvent({
        userId: user.id,
        userEmail: user.email,
        action: "AUTH_LOGIN",
        details: { mode: "demo-session" },
      }),
    ]);

    await setSessionCookie(token, expiresAt);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const user = token ? await getSessionUser() : null;

    await Promise.all([
      token ? deleteSessionToken(token) : Promise.resolve(),
      clearSessionCookie(),
      user
        ? logAuditEvent({
            userId: user.id,
            userEmail: user.email,
            action: "AUTH_LOGOUT",
          })
        : Promise.resolve(),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
