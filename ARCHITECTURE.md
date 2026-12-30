# DraftSpace Architecture

## Overview

DraftSpace is a single full-stack **Next.js (App Router)** application designed to minimize deployment overhead and maximize product polish within a 4-hour timebox. UI pages, API Route Handlers, authorization logic, and database access all live in one TypeScript codebase with clear module boundaries.

```text
Browser (React + Tiptap)
        │  HttpOnly session cookie (draftspace_session)
        ▼
Next.js App Router Pages & API Route Handlers (src/app/**)
        │  Zod input validation + requireSessionUser()
        ▼
Domain / Authorization Services (src/lib/documents.ts, src/lib/auth.ts)
        │  Parameterized SQL queries
        ▼
LibSQL / Turso Client (src/lib/db.ts)
        ├── Local dev: file:./draftspace.db
        └── Production: Turso (libsql://...)
```

## Database Schema

Four tables in LibSQL with foreign keys enabled:

- **`users`** — Seeded workspace accounts (`id`, `name`, `email` UNIQUE, `title`, `avatar_initials`, `created_at`).
- **`documents`** — Document metadata and content (`id`, `title`, `content_json`, `content_text`, `owner_id` FK, `created_at`, `updated_at`).
- **`document_shares`** — Sharing relationships with `UNIQUE(document_id, user_id)` and `CHECK (permission IN ('viewer', 'editor'))`.
- **`sessions`** — Server-side session tokens (`token` PK, `user_id` FK, `created_at`, `expires_at`) indexed by `user_id`.
- **`audit_logs`** — Structured security and activity trail (`id`, `user_id`, `user_email`, `document_id`, `action`, `details`, `created_at`).

## Encryption & Security

- **AES-256-GCM encryption at rest (`src/lib/crypto.ts`):** Both `content_json` and `content_text` are encrypted with a random 12-byte IV and GCM auth tag (`enc:v1:<iv>:<tag>:<ciphertext>`) before writing to LibSQL/Turso. Raw database dumps contain zero plaintext document body content. Search filtering runs in memory against the current user's decrypted accessible documents.
- **Audit logging (`src/lib/audit.ts`):** Logs auth events, creates, updates, imports, exports, shares, revocations, rejected imports, and denied access attempts both to `audit_logs` (viewable by document owners via the Activity Log drawer) and structured JSON server logs.
- **Non-blocking large-file rejection:** Client metadata validation rejects files > 1 MB *before* reading into browser memory, `XMLHttpRequest` provides upload progress and mid-flight cancellation, and the server checks `Content-Length` before calling `request.formData()` (returning `413 Payload Too Large` without buffering).

## Key Technical Decisions

1. **Single Next.js app over separate frontend + FastAPI backend:** Eliminates CORS setup, duplicate types, and two deployment pipelines while keeping server-side validation cleanly isolated in `src/lib/`.
2. **Tiptap JSON as the persistence format:** Avoids raw HTML sanitization risks and preserves exact editor structure across reloads.
3. **Server-validated DB sessions over client-supplied user IDs:** Even though demo login is passwordless for reviewer ease, every API route verifies the `draftspace_session` cookie against the `sessions` table before executing any query.
4. **Pure import/export utilities (`src/lib/tiptap.ts`):** Keeping `.txt`/`.md` parsing and validation pure makes them straightforward to test with Vitest and reuse across both API routes and future features.
5. **Graceful debounced auto-save:** Edits are debounced by 750 ms, in-flight requests are serialized, and failed saves keep dirty state locally with an explicit Retry action and `beforeunload` guard.

## Authorization Matrix

| Action | Owner | Editor | Viewer | Other User |
| --- | :---: | :---: | :---: | :---: |
| Read document | Yes | Yes | Yes | No (`403`) |
| Rename / edit content | Yes | Yes | No (`403`) | No (`403`) |
| Export `.md` / `.txt` | Yes | Yes | Yes | No (`403`) |
| Share / change role / revoke | Yes | No (`403`) | No (`403`) | No (`403`) |
| Delete document | Yes | No (`403`) | No (`403`) | No (`403`) |

## Intentional Scope Cuts

- **Real-time multi-cursor collaboration (CRDT/WebSockets):** High operational complexity relative to the 4-hour timebox.
- **DOCX/PDF import:** `.txt` and `.md` cover the core import workflow reliably without brittle binary parsers.
- **Production auth (passwords/OAuth/MFA):** Scoped to seeded demo accounts so reviewers can test sharing in one click.
- **Comments & version history:** Deferred until core CRUD, persistence, import, and access control are solid.
