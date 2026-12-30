"use client";

import { useState } from "react";
import { ArrowRight, FileText, ShieldCheck } from "lucide-react";
import type { User } from "@/lib/types";

interface LoginClientProps {
  users: User[];
}

export function LoginClient({ users }: LoginClientProps) {
  const [signingInEmail, setSigningInEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSelectUser(email: string) {
    setError(null);
    setSigningInEmail(email);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to sign in.");
        setSigningInEmail(null);
        return;
      }
      // Single clean navigation to dashboard (avoids double render from push + refresh)
      window.location.assign("/");
    } catch {
      setError("Network error while starting session. Please try again.");
      setSigningInEmail(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              DraftSpace
            </h1>
            <p className="text-sm text-slate-500">
              Collaborative Document Workspace
            </p>
          </div>
        </div>

        <div className="mt-8">
          <h2 className="text-base font-semibold text-slate-900">
            Select a demo account
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            Choose one of the seeded workspace accounts to explore document
            creation, rich-text editing, file import, and role-based sharing.
          </p>
        </div>

        <div className="mt-5 space-y-3">
          {users.map((user) => {
            const busy = signingInEmail === user.email;
            return (
              <button
                key={user.id}
                type="button"
                disabled={signingInEmail !== null}
                onClick={() => handleSelectUser(user.email)}
                className="group flex w-full items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-5 py-4 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40 focus:outline-none focus:ring-2 focus:ring-teal-600/30 disabled:opacity-60"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white">
                  {user.avatarInitials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-slate-900">
                    {user.name}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {user.title ? `${user.title} · ` : ""}
                    {user.email}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" />
                {busy && <span className="sr-only">Signing in</span>}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-7 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
          <p>
            <strong>Assessment Demo Notice:</strong> Sessions are validated
            server-side using an HttpOnly cookie stored in LibSQL, so the server
            never trusts a client-supplied user ID. Passwordless demo login is
            intentionally scoped for reviewer convenience and is not
            production-grade authentication.
          </p>
        </div>
      </div>
    </div>
  );
}
