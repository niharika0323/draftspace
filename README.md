# DraftSpace

DraftSpace is a lightweight collaborative document workspace built with Next.js (App Router), TypeScript, Tailwind CSS, Tiptap, and LibSQL/Turso.

## Live Deployment & Walkthrough

- **Live URL:** `https://your-draftspace-deployment.vercel.app` (placeholder — update after deploying)
- **Walkthrough Video:** See [`WALKTHROUGH_URL.txt`](./WALKTHROUGH_URL.txt)

## Key Features

- **Document CRUD & Rich-Text Editing**
  - Create, rename, edit, reopen, and delete documents.
  - Tiptap editor supporting headings (`H1`, `H2`, `H3`), bold, italic, underline, bullet lists, numbered lists, and undo/redo.
  - Content persisted as structured Tiptap JSON so formatting survives reloads.
  - Debounced auto-save with clear `Saving…`, `Saved`, and `Save failed — Retry` indicators. Local edits are preserved if a save fails.
- **File Import (`.txt`, `.md`, and `.docx`)**
  - Import plain text (`.txt`), Markdown (`.md`), or Word (`.docx`) files up to **1 MB** into new editable documents.
  - File name (without extension) becomes the initial document title.
  - Client- and server-side validation for extension, size (`413 Payload Too Large` before buffering), emptiness, binary/ZIP magic-byte checks, and upload progress/cancel.
  - PDF import is intentionally excluded from this MVP.
- **Sharing & Server-Side Access Control**
  - Two seeded demo accounts for reviewer convenience.
  - Share documents by email with **Editor** or **Viewer** permissions.
  - Only document owners can manage sharing or delete documents.
  - **My Documents**, **Shared with Me**, **All Documents**, and search filtering.
  - Server-side authorization on every document and sharing API route.
- **Optional Export**
  - Export accessible documents as Markdown (`.md`) or plain text (`.txt`).

## Seeded Demo Accounts

| Name | Email | Role Title |
| --- | --- | --- |
| Maya Patel | `maya.patel@draftspace.demo` | Product Lead |
| David Kim | `david.kim@draftspace.demo` | Staff Engineer |

> **Demo Auth Scope Notice:** Passwordless demo login is intentionally scoped for assessment review and is **not** production-grade authentication. Sessions are still validated server-side via an `HttpOnly`, `SameSite=Lax` cookie backed by a `sessions` table in LibSQL — the backend never trusts a user ID sent by the browser.

## Tech Stack

- **Frontend / Backend:** Next.js 15 (App Router) + TypeScript + React 19
- **Rich-Text Editor:** Tiptap (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-underline`, `@tiptap/extension-placeholder`)
- **Styling / Icons:** Tailwind CSS v4 + Lucide React
- **Database:** LibSQL / Turso (`@libsql/client`)
- **Validation:** Zod
- **Testing:** Vitest

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env.local
   ```

   For local development, the default `TURSO_DATABASE_URL="file:./draftspace.db"` works out of the box with no external services or paid dependencies required.

3. **Initialize and seed the database**

   ```bash
   npm run db:seed
   ```

   *(The app also runs idempotent schema initialization and seeding automatically on first access.)*

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`, pick a seeded account, and explore the workspace.

## Testing & Verification

```bash
npm test          # Run Vitest unit & authorization tests
npm run lint      # ESLint checks
npm run typecheck # TypeScript strict type checking
npm run build     # Production Next.js build
```

## Deploying to Vercel + Turso

1. Create a free [Turso](https://turso.tech/) database and generate an auth token.
2. In your Vercel project settings, set:
   - `TURSO_DATABASE_URL` = `libsql://<your-db>.turso.io`
   - `TURSO_AUTH_TOKEN` = `<your-turso-token>`
3. Deploy the repository to Vercel. Schema creation and demo seeding run automatically on the first request.

## Environment Variables

See [`.env.example`](./.env.example).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `TURSO_DATABASE_URL` | Optional locally / Required on Vercel | `file:./draftspace.db` | LibSQL file path or Turso URL |
| `TURSO_AUTH_TOKEN` | Required for remote Turso | `""` | Turso auth token |
| `ENCRYPTION_KEY` | Recommended in production | Dev fallback | 32-byte hex key for AES-256-GCM document encryption at rest |
| `SESSION_TTL_HOURS` | Optional | `24` | Demo session lifetime in hours |

## Known Limitations & Scope Cuts

- No real-time simultaneous editing / CRDTs / WebSockets.
- No inline comments, suggestion mode, or version history.
- No DOCX or PDF import (only `.txt` and `.md` up to 1 MB).
- Passwordless demo account switching instead of full OAuth/password authentication.
