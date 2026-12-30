"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bold,
  Check,
  Download,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Redo2,
  Share2,
  ShieldCheck,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { AccountSwitcher } from "@/components/AccountSwitcher";
import { ActivityLogDrawer } from "@/components/ActivityLogDrawer";
import { ShareDialog } from "@/components/ShareDialog";
import type { DocumentDetail, ShareEntry, TiptapDoc, User } from "@/lib/types";

type SaveStatus = "saved" | "saving" | "unsaved" | "error";

interface DocumentEditorClientProps {
  initialDocument: DocumentDetail;
  currentUser: User;
  users: User[];
}

export function DocumentEditorClient({
  initialDocument,
  currentUser,
  users,
}: DocumentEditorClientProps) {
  const router = useRouter();
  const [doc, setDoc] = useState<DocumentDetail>(initialDocument);
  const [title, setTitle] = useState(initialDocument.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string>(
    initialDocument.updatedAt
  );
  const [showShare, setShowShare] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const canEdit = doc.role === "owner" || doc.role === "editor";
  const isOwner = doc.role === "owner";

  const latestTitleRef = useRef(title);
  const latestContentRef = useRef<TiptapDoc>(initialDocument.contentJson);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const savingInFlightRef = useRef(false);

  const persistChanges = useCallback(async () => {
    if (!canEdit) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (savingInFlightRef.current) {
      dirtyRef.current = true;
      return;
    }

    savingInFlightRef.current = true;
    dirtyRef.current = false;
    let hadError = false;
    setSaveStatus("saving");
    setSaveError(null);

    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: latestTitleRef.current.trim() || "Untitled Document",
          contentJson: latestContentRef.current,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        hadError = true;
        dirtyRef.current = true;
        setSaveStatus("error");
        setSaveError(data.error ?? "Failed to save changes.");
        return;
      }

      setLastSavedAt(data.document.updatedAt);
      if (!dirtyRef.current) {
        setSaveStatus("saved");
      }
    } catch {
      hadError = true;
      dirtyRef.current = true;
      setSaveStatus("error");
      setSaveError("Connection lost. Your changes are kept locally — retry to save.");
    } finally {
      savingInFlightRef.current = false;
      if (dirtyRef.current && !hadError) {
        // Flush any edits made while the previous request was in flight
        saveTimerRef.current = setTimeout(() => {
          persistChanges();
        }, 600);
      }
    }
  }, [canEdit, doc.id]);

  const scheduleAutoSave = useCallback(() => {
    if (!canEdit) return;
    dirtyRef.current = true;
    setSaveStatus("unsaved");
    setSaveError(null);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      persistChanges();
    }, 750);
  }, [canEdit, persistChanges]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: canEdit
          ? "Start writing your document…"
          : "This document is read-only.",
      }),
    ],
    content: initialDocument.contentJson,
    editable: canEdit,
    immediatelyRender: false,
    onCreate: ({ editor: activeEditor }) => {
      const text = activeEditor.getText().trim();
      setWordCount(text ? text.split(/\s+/).length : 0);
    },
    onUpdate: ({ editor: activeEditor }) => {
      latestContentRef.current = activeEditor.getJSON() as TiptapDoc;
      const text = activeEditor.getText().trim();
      setWordCount(text ? text.split(/\s+/).length : 0);
      scheduleAutoSave();
    },
  });

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (dirtyRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (canEdit) {
          persistChanges();
        }
      }
    }
    function handleClickOutside(event: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setShowExportMenu(false);
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [canEdit, persistChanges]);

  function handleTitleChange(nextValue: string) {
    setTitle(nextValue);
    latestTitleRef.current = nextValue;
    scheduleAutoSave();
  }

  function handleTitleBlur() {
    if (dirtyRef.current && canEdit) {
      persistChanges();
    }
  }

  function handleSharesUpdated(shares: ShareEntry[]) {
    setDoc((prev) => ({
      ...prev,
      shares,
      shareCount: shares.length,
    }));
  }

  const formattedSavedTime = new Date(lastSavedAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/70">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              title="Back to documents"
              aria-label="Back to documents"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={title}
                readOnly={!canEdit}
                onChange={(e) => handleTitleChange(e.target.value)}
                onBlur={handleTitleBlur}
                placeholder="Untitled Document"
                aria-label="Document title"
                className={`w-full max-w-md truncate rounded px-1.5 py-0.5 text-sm font-semibold text-slate-900 focus:outline-none ${
                  canEdit
                    ? "hover:bg-slate-100 focus:bg-slate-50 focus:ring-2 focus:ring-teal-600/20"
                    : "cursor-default"
                }`}
              />
              <div className="flex items-center gap-2 px-1.5 text-[11px] text-slate-500">
                {canEdit ? (
                  <>
                    {saveStatus === "saving" && (
                      <span className="inline-flex items-center gap-1 text-slate-600">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Saving…
                      </span>
                    )}
                    {saveStatus === "saved" && (
                      <span className="inline-flex items-center gap-1 text-teal-700">
                        <Check className="h-3 w-3" />
                        Saved at {formattedSavedTime}
                      </span>
                    )}
                    {saveStatus === "unsaved" && (
                      <span className="text-slate-500">Unsaved changes…</span>
                    )}
                    {saveStatus === "error" && (
                      <span className="inline-flex items-center gap-1 font-medium text-red-600">
                        <AlertCircle className="h-3 w-3" />
                        Save failed
                        <button
                          type="button"
                          onClick={persistChanges}
                          className="ml-1 underline hover:text-red-800"
                        >
                          Retry
                        </button>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Lock className="h-3 w-3" />
                    View-only access
                  </span>
                )}
                {doc.encryptedAtRest && (
                  <span
                    className="hidden items-center gap-1 text-slate-400 sm:inline-flex"
                    title="Document content is encrypted at rest using AES-256-GCM"
                  >
                    <span aria-hidden="true">·</span>
                    <ShieldCheck className="h-3 w-3 text-teal-700" />
                    Encrypted
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setShowExportMenu((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export</span>
              </button>
              {showExportMenu && (
                <div className="absolute right-0 z-40 mt-1.5 w-40 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                  <a
                    href={`/api/documents/${doc.id}/export?format=md`}
                    onClick={() => setShowExportMenu(false)}
                    className="block px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Markdown (.md)
                  </a>
                  <a
                    href={`/api/documents/${doc.id}/export?format=txt`}
                    onClick={() => setShowExportMenu(false)}
                    className="block px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Plain Text (.txt)
                  </a>
                </div>
              )}
            </div>

            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={() => setShowActivity(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  title="View activity & security logs"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Activity</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowShare(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              </>
            )}

            <AccountSwitcher
              currentUser={currentUser}
              users={users}
              onSwitched={() => {
                router.push("/");
                router.refresh();
              }}
            />
          </div>
        </div>

        {canEdit && editor && (
          <div className="border-t border-slate-200 bg-slate-50/90">
            <div className="mx-auto flex max-w-6xl items-center gap-0.5 overflow-x-auto px-4 py-1.5 sm:px-6">
              <ToolbarButton
                label="Undo"
                onClick={() => editor.chain().focus().undo().run()}
                disabled={!editor.can().undo()}
              >
                <Undo2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Redo"
                onClick={() => editor.chain().focus().redo().run()}
                disabled={!editor.can().redo()}
              >
                <Redo2 className="h-4 w-4" />
              </ToolbarButton>

              <span className="mx-1.5 h-4 w-px bg-slate-300" />

              <ToolbarButton
                label="Heading 1"
                active={editor.isActive("heading", { level: 1 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 1 }).run()
                }
              >
                <Heading1 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Heading 2"
                active={editor.isActive("heading", { level: 2 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 2 }).run()
                }
              >
                <Heading2 className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Heading 3"
                active={editor.isActive("heading", { level: 3 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 3 }).run()
                }
              >
                <Heading3 className="h-4 w-4" />
              </ToolbarButton>

              <span className="mx-1.5 h-4 w-px bg-slate-300" />

              <ToolbarButton
                label="Bold"
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Italic"
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Underline"
                active={editor.isActive("underline")}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
              >
                <UnderlineIcon className="h-4 w-4" />
              </ToolbarButton>

              <span className="mx-1.5 h-4 w-px bg-slate-300" />

              <ToolbarButton
                label="Bullet List"
                active={editor.isActive("bulletList")}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              >
                <List className="h-4 w-4" />
              </ToolbarButton>
              <ToolbarButton
                label="Numbered List"
                active={editor.isActive("orderedList")}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered className="h-4 w-4" />
              </ToolbarButton>
            </div>
          </div>
        )}
      </header>

      {saveError && (
        <div
          role="alert"
          className="mx-auto mt-4 w-full max-w-4xl px-4 sm:px-6"
        >
          <div className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            <span>{saveError}</span>
            <button
              type="button"
              onClick={persistChanges}
              className="ml-3 rounded border border-red-300 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
            >
              Retry save
            </button>
          </div>
        </div>
      )}

      {!canEdit && (
        <div className="mx-auto mt-4 w-full max-w-4xl px-4 sm:px-6">
          <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            <span>
              You are viewing this document shared by{" "}
              <strong>{doc.ownerName}</strong> with <strong>Viewer</strong>{" "}
              permission. Editing is disabled on both the client and backend
              API.
            </span>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="rounded-lg border border-slate-200 bg-white px-8 py-10 shadow-sm sm:px-14 sm:py-12">
          <EditorContent editor={editor} />
        </div>
        <div className="mt-3 flex items-center justify-between px-1 text-xs text-slate-400">
          <span>
            {wordCount} {wordCount === 1 ? "word" : "words"}
            {wordCount > 0 ? ` · ${Math.max(1, Math.ceil(wordCount / 200))} min read` : ""}
          </span>
          {canEdit && <span>Press Ctrl/⌘ + S to save immediately</span>}
        </div>
      </main>

      {showShare && (
        <ShareDialog
          documentId={doc.id}
          documentTitle={title || doc.title}
          ownerName={doc.ownerName}
          ownerEmail={doc.ownerEmail}
          initialShares={doc.shares}
          availableUsers={users}
          currentUserId={currentUser.id}
          onClose={() => setShowShare(false)}
          onSharesUpdated={handleSharesUpdated}
        />
      )}

      {showActivity && (
        <ActivityLogDrawer
          documentId={doc.id}
          documentTitle={title || doc.title}
          onClose={() => setShowActivity(false)}
        />
      )}
    </div>
  );
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`rounded p-1.5 transition-colors disabled:opacity-40 ${
        active
          ? "bg-teal-100 text-teal-800"
          : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
      }`}
    >
      {children}
    </button>
  );
}
