"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Upload, X } from "lucide-react";
import type { DocumentDetail } from "@/lib/types";

const MAX_BYTES = 1 * 1024 * 1024; // 1 MB
const ALLOWED_EXT = [".txt", ".md", ".docx"];

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(0.1, bytes / 1024).toFixed(1)} KB`;
}

interface ImportDialogProps {
  onClose: () => void;
  onImported: (doc: DocumentDetail) => void;
}

export function ImportDialog({ onClose, onImported }: ImportDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
    };
  }, []);

  // Validate metadata BEFORE reading any file bytes into memory so large files never freeze the browser
  function validateClientFile(file: File): string | null {
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
      return "Unsupported file type. Only .txt, .md, and .docx files are supported.";
    }
    if (file.size === 0) {
      return "The selected file is empty.";
    }
    if (file.size > MAX_BYTES) {
      return `File is ${formatFileSize(file.size)}, which exceeds the 1.0 MB maximum size limit. Upload rejected instantly without buffering.`;
    }
    return null;
  }

  function handleFileSelected(file: File | null) {
    setError(null);
    setProgress(0);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationError = validateClientFile(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      return;
    }
    setSelectedFile(file);
  }

  function handleCancelUpload() {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setUploading(false);
    setProgress(0);
    setError("Upload canceled.");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Please select a .txt, .md, or .docx file to import.");
      return;
    }

    setError(null);
    setUploading(true);
    setProgress(5);

    const formData = new FormData();
    formData.append("file", selectedFile);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/api/documents/import");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 100));
        setProgress(pct);
      }
    };

    xhr.onload = () => {
      xhrRef.current = null;
      setUploading(false);
      let data: { document?: DocumentDetail; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        setError("Unexpected server response during import.");
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.document) {
        setProgress(100);
        onImported(data.document);
        return;
      }

      setProgress(0);
      setError(data.error ?? "Failed to import file.");
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      setUploading(false);
      setProgress(0);
      setError("Network error while uploading file. Please try again.");
    };

    xhr.onabort = () => {
      xhrRef.current = null;
    };

    xhr.send(formData);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="import-dialog-title"
              className="text-base font-semibold text-slate-900"
            >
              Import File
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Creates a new encrypted, editable document from your file.
            </p>
          </div>
          <button
            type="button"
            onClick={uploading ? handleCancelUpload : onClose}
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close import dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (uploading) return;
              const file = e.dataTransfer.files?.[0] ?? null;
              handleFileSelected(file);
            }}
            onClick={() => !uploading && inputRef.current?.click()}
            className={`rounded-lg border-2 border-dashed px-5 py-8 text-center transition-colors ${
              uploading
                ? "cursor-default border-slate-200 bg-slate-50"
                : dragActive
                ? "cursor-pointer border-teal-600 bg-teal-50/50"
                : "cursor-pointer border-slate-300 bg-slate-50 hover:border-teal-500"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              disabled={uploading}
              accept=".txt,.md,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
            />
            <Upload className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              Click to choose a file or drag and drop
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Supported: <strong>.txt</strong>, <strong>.md</strong>, and{" "}
              <strong>.docx</strong> (max <strong>1 MB</strong>)
            </p>
          </div>

          {selectedFile && (
            <div className="space-y-2 rounded-md border border-teal-200 bg-teal-50/60 px-3 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-teal-700" />
                  <span className="truncate font-medium text-slate-900">
                    {selectedFile.name}
                  </span>
                </div>
                <span className="shrink-0 text-xs text-slate-600">
                  {formatFileSize(selectedFile.size)}
                </span>
              </div>
              {uploading && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
                    <div
                      className="h-full rounded-full bg-teal-700 transition-all duration-150"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-medium text-teal-800">
                    Uploading & encrypting… {progress}%
                  </p>
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700"
            >
              {error}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-slate-500">
            Oversized files are rejected before reading into browser or server
            memory to prevent UI freezing. Word (.docx) headings, lists, and
            inline formatting are converted into rich text automatically. PDF
            import is excluded from this MVP.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            {uploading ? (
              <button
                type="button"
                onClick={handleCancelUpload}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel Upload
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedFile}
                  className="rounded-md bg-teal-700 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                >
                  Import Document
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
