"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FilePlus2,
  FileText,
  FolderOpen,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { AccountSwitcher } from "@/components/AccountSwitcher";
import { ImportDialog } from "@/components/ImportDialog";
import { ShareDialog } from "@/components/ShareDialog";
import { formatRelativeTime, formatRoleLabel } from "@/lib/format";
import type {
  DocumentDetail,
  DocumentFilter,
  DocumentSummary,
  User,
} from "@/lib/types";

interface DashboardClientProps {
  initialUser: User;
  users: User[];
  initialDocuments: DocumentSummary[];
}

export function DashboardClient({
  initialUser,
  users,
  initialDocuments,
}: DashboardClientProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<User>(initialUser);
  const [documents, setDocuments] =
    useState<DocumentSummary[]>(initialDocuments);
  const [filter, setFilter] = useState<DocumentFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [shareTarget, setShareTarget] = useState<DocumentDetail | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isInitialMountRef = useRef(true);

  const fetchDocuments = useCallback(
    async (nextFilter: DocumentFilter, nextQuery: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("filter", nextFilter);
        if (nextQuery.trim()) params.set("q", nextQuery.trim());

        const res = await fetch(`/api/documents?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "Failed to load documents.");
          return;
        }
        setDocuments(data.documents);
      } catch {
        setError("Network error while loading documents. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    // Skip redundant fetch on initial mount — server page already passed initialDocuments
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchDocuments(filter, searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [filter, searchQuery, currentUser.id, fetchDocuments]);

  async function handleCreateDocument() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled Document" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create document.");
        return;
      }
      router.push(`/docs/${data.document.id}`);
    } catch {
      setError("Network error while creating document.");
    } finally {
      setCreating(false);
    }
  }

  async function handleOpenShare(docId: string) {
    setError(null);
    try {
      const res = await fetch(`/api/documents/${docId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to load sharing settings.");
        return;
      }
      setShareTarget(data.document);
    } catch {
      setError("Network error while loading sharing settings.");
    }
  }

  async function handleDelete(doc: DocumentSummary) {
    const confirmed = window.confirm(
      `Delete "${doc.title}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(doc.id);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not delete document.");
        return;
      }
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
    } catch {
      setError("Network error while deleting document.");
    } finally {
      setDeletingId(null);
    }
  }

  const tabs: Array<{
    id: DocumentFilter;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "all",
      label: "All Documents",
      icon: <FolderOpen className="h-4 w-4" />,
    },
    {
      id: "mine",
      label: "My Documents",
      icon: <FileText className="h-4 w-4" />,
    },
    {
      id: "shared",
      label: "Shared with Me",
      icon: <Users className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/60">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-teal-700 text-white">
              <FileText className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              DraftSpace
            </span>
          </div>

          <div className="hidden flex-1 max-w-md md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents by title or content…"
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          <AccountSwitcher
            currentUser={currentUser}
            users={users}
            onSwitched={(nextUser) => {
              setCurrentUser(nextUser);
              setShareTarget(null);
            }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Documents
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-500">
              <span>
                Signed in as {currentUser.name} ({currentUser.email})
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-teal-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                AES-256-GCM encrypted
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <Upload className="h-4 w-4 text-slate-500" />
              Import File
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateDocument}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30 disabled:opacity-60"
            >
              <FilePlus2 className="h-4 w-4" />
              {creating ? "Creating…" : "New Document"}
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-b border-slate-200 sm:flex-row sm:items-center sm:justify-between">
          <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Filter documents">
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "border-teal-700 text-teal-800"
                      : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="pb-2 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents…"
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {loading ? (
            <div className="divide-y divide-slate-100">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-5 py-4"
                >
                  <div className="space-y-2">
                    <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                    <div className="h-3 w-72 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : documents.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <FileText className="mx-auto h-8 w-8 text-slate-300" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900">
                {searchQuery.trim()
                  ? "No matching documents"
                  : filter === "shared"
                  ? "Nothing shared with you yet"
                  : "No documents yet"}
              </h2>
              <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
                {searchQuery.trim()
                  ? "Try a different search term or clear the search filter."
                  : filter === "shared"
                  ? "When another user shares a document with your email, it will appear here."
                  : "Create a blank document or import a .txt or .md file to get started."}
              </p>
              {!searchQuery.trim() && filter !== "shared" && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateDocument}
                    className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    New Document
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowImport(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import File
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Mobile card layout */}
              <div className="divide-y divide-slate-100 md:hidden">
                {documents.map((doc) => (
                  <div key={doc.id} className="space-y-2.5 p-4">
                    <Link href={`/docs/${doc.id}`} prefetch={false} className="block">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-teal-700" />
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {doc.title}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${
                            doc.role === "owner"
                              ? "bg-slate-100 text-slate-700"
                              : doc.role === "editor"
                              ? "bg-teal-50 text-teal-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {formatRoleLabel(doc.role)}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 pl-6 text-xs text-slate-500">
                        {doc.excerpt}
                      </p>
                    </Link>
                    <div className="flex items-center justify-between pl-6">
                      <span className="text-[11px] text-slate-500">
                        {doc.ownerId === currentUser.id ? "You" : doc.ownerName}{" "}
                        · {formatRelativeTime(doc.updatedAt)}
                      </span>
                      <div className="inline-flex items-center gap-1">
                        {doc.role === "owner" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenShare(doc.id)}
                              className="rounded p-1.5 text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                              aria-label={`Share ${doc.title}`}
                            >
                              <Share2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === doc.id}
                              onClick={() => handleDelete(doc)}
                              className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Delete ${doc.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <Link
                          href={`/docs/${doc.id}`}
                          prefetch={false}
                          className="ml-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          {doc.role === "viewer" ? "View" : "Open"}
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table layout */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Document</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Access</th>
                      <th className="px-4 py-3">Updated</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.map((doc) => (
                      <tr
                        key={doc.id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="max-w-md px-5 py-3.5">
                          <Link
                            href={`/docs/${doc.id}`}
                            prefetch={false}
                            className="group block focus:outline-none"
                          >
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 shrink-0 text-teal-700" />
                              <span className="truncate font-medium text-slate-900 group-hover:text-teal-800">
                                {doc.title}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate pl-6 text-xs text-slate-500">
                              {doc.excerpt}
                            </p>
                          </Link>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700">
                              {doc.ownerInitials}
                            </span>
                            <span className="truncate">
                              {doc.ownerId === currentUser.id
                                ? "You"
                                : doc.ownerName}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 font-medium ${
                              doc.role === "owner"
                                ? "bg-slate-100 text-slate-700"
                                : doc.role === "editor"
                                ? "bg-teal-50 text-teal-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {formatRoleLabel(doc.role)}
                            {doc.role === "owner" && doc.shareCount > 0
                              ? ` · Shared (${doc.shareCount})`
                              : ""}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatRelativeTime(doc.updatedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {doc.role === "owner" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenShare(doc.id)}
                                  className="rounded p-1.5 text-slate-500 transition-colors hover:bg-teal-50 hover:text-teal-700"
                                  title="Share document"
                                  aria-label={`Share ${doc.title}`}
                                >
                                  <Share2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === doc.id}
                                  onClick={() => handleDelete(doc)}
                                  className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                  title="Delete document"
                                  aria-label={`Delete ${doc.title}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            <Link
                              href={`/docs/${doc.id}`}
                              prefetch={false}
                              className="ml-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:text-teal-800"
                            >
                              {doc.role === "viewer" ? "View" : "Open"}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>

      {showImport && (
        <ImportDialog
          onClose={() => setShowImport(false)}
          onImported={(doc) => {
            setShowImport(false);
            router.push(`/docs/${doc.id}`);
          }}
        />
      )}

      {shareTarget && (
        <ShareDialog
          documentId={shareTarget.id}
          documentTitle={shareTarget.title}
          ownerName={shareTarget.ownerName}
          ownerEmail={shareTarget.ownerEmail}
          initialShares={shareTarget.shares}
          availableUsers={users}
          currentUserId={currentUser.id}
          onClose={() => setShareTarget(null)}
          onSharesUpdated={() => fetchDocuments(filter, searchQuery)}
        />
      )}
    </div>
  );
}
