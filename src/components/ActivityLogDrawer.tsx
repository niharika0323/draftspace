"use client";

import { useEffect, useState } from "react";
import { Activity, AlertTriangle, Loader2, ShieldCheck, X } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";
import type { AuditLogView } from "@/lib/types";

interface ActivityLogDrawerProps {
  documentId: string;
  documentTitle: string;
  onClose: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  DOC_CREATED: "Document created",
  DOC_IMPORTED: "Document imported from file",
  DOC_UPDATED: "Content or title saved",
  DOC_DELETED: "Document deleted",
  DOC_EXPORTED: "Document exported",
  DOC_SHARED: "Access granted / updated",
  DOC_SHARE_REVOKED: "Access revoked",
  ACCESS_DENIED: "Unauthorized access blocked",
  IMPORT_REJECTED: "Invalid import rejected",
  AUTH_LOGIN: "Signed in",
  AUTH_LOGOUT: "Signed out",
};

function formatDetails(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const entries = Object.entries(parsed).filter(
      ([, value]) => value !== undefined && value !== null && value !== ""
    );
    if (entries.length === 0) return "";
    return entries
      .map(([key, value]) => `${key}: ${String(value)}`)
      .join(" · ");
  } catch {
    return "";
  }
}

export function ActivityLogDrawer({
  documentId,
  documentTitle,
  onClose,
}: ActivityLogDrawerProps) {
  const [logs, setLogs] = useState<AuditLogView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/documents/${documentId}/logs`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data.error ?? "Unable to load activity logs.");
          return;
        }
        if (!cancelled) setLogs(data.logs ?? []);
      } catch {
        if (!cancelled) setError("Network error while loading activity logs.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-drawer-title"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-700" />
              <h2
                id="activity-drawer-title"
                className="text-base font-semibold text-slate-900"
              >
                Activity & Security Log
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {documentTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close activity log"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-100 bg-teal-50/50 px-5 py-2.5 text-xs text-teal-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" />
            <span>
              Document body encrypted at rest with <strong>AES-256-GCM</strong>.
              Only the owner can view these audit logs.
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading audit trail…
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error}
            </div>
          ) : logs.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No audit events recorded for this document yet.
            </p>
          ) : (
            <ol className="space-y-3">
              {logs.map((log) => {
                const isWarning =
                  log.action === "ACCESS_DENIED" ||
                  log.action === "IMPORT_REJECTED";
                const detailsText = formatDetails(log.details);
                return (
                  <li
                    key={log.id}
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      isWarning
                        ? "border-amber-200 bg-amber-50/60"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                        {isWarning && (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        )}
                        {ACTION_LABELS[log.action] ?? log.action}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-500">
                        {formatRelativeTime(log.createdAt)}
                      </span>
                    </div>
                    {detailsText && (
                      <p className="mt-1 break-words text-[11px] text-slate-600">
                        {detailsText}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-slate-400">
                      Actor: {log.userEmail || log.userId || "System"}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
