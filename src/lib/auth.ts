import crypto from "crypto";
import { cookies } from "next/headers";
import { ensureDbReady } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { User } from "@/lib/types";

export const SESSION_COOKIE_NAME = "draftspace_session";

function getSessionTtlMs(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS || "24");
  const safeHours = Number.isFinite(hours) && hours > 0 ? hours : 24;
  return safeHours * 60 * 60 * 1000;
}

function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    title: String(row.title ?? ""),
    avatarInitials: String(row.avatar_initials ?? ""),
    createdAt: String(row.created_at),
  };
}

export async function listDemoUsers(): Promise<User[]> {
  const db = await ensureDbReady();
  const res = await db.execute(
    `SELECT id, name, email, title, avatar_initials, created_at FROM users ORDER BY name ASC`
  );
  return res.rows.map((row) => mapUserRow(row as Record<string, unknown>));
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const db = await ensureDbReady();
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const res = await db.execute({
    sql: `SELECT id, name, email, title, avatar_initials, created_at FROM users WHERE LOWER(email) = ? LIMIT 1`,
    args: [normalized],
  });
  if (res.rows.length === 0) return null;
  return mapUserRow(res.rows[0] as Record<string, unknown>);
}

export async function createSessionForUser(userId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const db = await ensureDbReady();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getSessionTtlMs());

  await db.execute({
    sql: `
      INSERT INTO sessions (token, user_id, created_at, expires_at)
      VALUES (?, ?, ?, ?)
    `,
    args: [token, userId, now.toISOString(), expiresAt.toISOString()],
  });

  return { token, expiresAt };
}

export async function getUserBySessionToken(token: string | undefined): Promise<User | null> {
  if (!token || typeof token !== "string" || token.length < 16) {
    return null;
  }

  const db = await ensureDbReady();
  const res = await db.execute({
    sql: `
      SELECT u.id, u.name, u.email, u.title, u.avatar_initials, u.created_at, s.expires_at
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
      LIMIT 1
    `,
    args: [token],
  });

  if (res.rows.length === 0) return null;

  const row = res.rows[0] as Record<string, unknown>;
  const expiresAt = new Date(String(row.expires_at));
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
    await db.execute({ sql: `DELETE FROM sessions WHERE token = ?`, args: [token] });
    return null;
  }

  return mapUserRow(row);
}

export async function deleteSessionToken(token: string | undefined): Promise<void> {
  if (!token) return;
  const db = await ensureDbReady();
  await db.execute({ sql: `DELETE FROM sessions WHERE token = ?`, args: [token] });
}

export async function getSessionUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getUserBySessionToken(token);
}

export async function requireSessionUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) {
    throw new AppError("Authentication required. Please select a demo account.", 401, "UNAUTHORIZED");
  }
  return user;
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
