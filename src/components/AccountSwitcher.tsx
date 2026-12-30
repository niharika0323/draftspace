"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, ShieldCheck } from "lucide-react";
import type { User } from "@/lib/types";

interface AccountSwitcherProps {
  currentUser: User;
  users?: User[];
  onSwitched?: (user: User) => void;
}

export function AccountSwitcher({ currentUser }: AccountSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    setOpen(false);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      // Proceed to login even if the dev server restarted or the network dropped
    } finally {
      setSigningOut(false);
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-semibold text-white">
          {currentUser.avatarInitials}
        </span>
        <span className="hidden max-w-[140px] truncate font-medium text-slate-900 sm:inline">
          {currentUser.name}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1.5 w-64 rounded-lg border border-slate-200 bg-white py-1.5 shadow-lg shadow-slate-900/5"
        >
          <div className="border-b border-slate-100 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white">
                {currentUser.avatarInitials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {currentUser.name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {currentUser.email}
                </p>
              </div>
            </div>
            {currentUser.title && (
              <p className="mt-2 inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                <ShieldCheck className="h-3 w-3 text-teal-700" />
                {currentUser.title}
              </p>
            )}
          </div>
          <div className="pt-1">
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 px-3.5 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4 text-slate-400" />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
