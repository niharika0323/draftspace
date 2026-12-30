"use client";

import { useState } from "react";
import { Lock, Trash2, UserPlus, X } from "lucide-react";
import type { ShareEntry, SharePermission, User } from "@/lib/types";

interface ShareDialogProps {
  documentId: string;
  documentTitle: string;
  ownerName: string;
  ownerEmail: string;
  initialShares: ShareEntry[];
  availableUsers: User[];
  currentUserId: string;
  onClose: () => void;
  onSharesUpdated?: (shares: ShareEntry[]) => void;
}

export function ShareDialog({
  documentId,
  documentTitle,
  ownerName,
  ownerEmail,
  initialShares,
  onClose,
  onSharesUpdated,
}: ShareDialogProps) {
  const [shares, setShares] = useState<ShareEntry[]>(initialShares);
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<SharePermission>("editor");
  const [submitting, setSubmitting] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function updateShares(next: ShareEntry[]) {
    setShares(next);
    onSharesUpdated?.(next);
  }

  async function handleShare(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Please enter a collaborator email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, permission }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update sharing access.");
        return;
      }
      updateShares(data.shares);
      setEmail("");
      setSuccessMessage(`Updated ${permission} access for ${trimmed}.`);
    } catch {
      setError("Network error while sharing document. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePermissionChange(
    userEmail: string,
    nextPermission: SharePermission
  ) {
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: userEmail, permission: nextPermission }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not change permission.");
        return;
      }
      updateShares(data.shares);
      setSuccessMessage(`Changed ${userEmail} to ${nextPermission}.`);
    } catch {
      setError("Network error while updating permission.");
    }
  }

  async function handleRevoke(userId: string, userEmail: string) {
    setError(null);
    setSuccessMessage(null);
    setRemovingUserId(userId);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/shares/${userId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to remove collaborator.");
        return;
      }
      updateShares(data.shares);
      setSuccessMessage(`Removed access for ${userEmail}.`);
    } catch {
      setError("Network error while removing access.");
    } finally {
      setRemovingUserId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dialog-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 pr-4">
            <h2
              id="share-dialog-title"
              className="truncate text-base font-semibold text-slate-900"
            >
              Share &ldquo;{documentTitle}&rdquo;
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Only the document owner can grant or revoke access.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close share dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <form onSubmit={handleShare} className="space-y-3">
            <label
              htmlFor="share-email"
              className="block text-xs font-medium text-slate-700"
            >
              Grant access by email
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="share-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@draftspace.demo"
                className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
              <select
                value={permission}
                onChange={(e) =>
                  setPermission(e.target.value as SharePermission)
                }
                aria-label="Permission level"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                {submitting ? "Sharing…" : "Share"}
              </button>
            </div>

            <p className="text-[11px] text-slate-500">
              Enter the exact email address of a registered workspace user.
            </p>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800"
            >
              {successMessage}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              People with access
            </h3>

            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {ownerName}
                  </p>
                  <p className="truncate text-xs text-slate-500">{ownerEmail}</p>
                </div>
                <span className="shrink-0 text-xs font-medium text-slate-500">
                  Owner
                </span>
              </div>

              {shares.length === 0 ? (
                <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-slate-500">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  <span>Private document — only you have access right now.</span>
                </div>
              ) : (
                shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {share.userName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {share.userEmail}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        value={share.permission}
                        onChange={(e) =>
                          handlePermissionChange(
                            share.userEmail,
                            e.target.value as SharePermission
                          )
                        }
                        aria-label={`Permission for ${share.userName}`}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
                      >
                        <option value="editor">Editor</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <button
                        type="button"
                        disabled={removingUserId === share.userId}
                        onClick={() =>
                          handleRevoke(share.userId, share.userEmail)
                        }
                        className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title="Remove access"
                        aria-label={`Remove ${share.userName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
