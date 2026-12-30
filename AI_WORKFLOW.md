# AI Workflow Note

## AI Tools Used

- **Antigravity IDE (coding assistant):** Used to scaffold the Next.js project structure, draft database schema/service modules, API Route Handlers, React/Tiptap UI components, Vitest test suites, and documentation templates.

## Where AI Materially Sped Up Work

- Boilerplate generation for Next.js 15 App Router route handlers with Zod validation and consistent error responses.
- Implementing Markdown-to-Tiptap JSON and Tiptap JSON-to-Markdown conversion utilities (`src/lib/tiptap.ts`).
- Writing initial authorization integration tests covering owner, editor, viewer, unauthorized user, and session revocation flows.

## Decisions & Review Responsibilities (Human Judgment)

- **Stack choice:** Chose a single full-stack Next.js + LibSQL/Turso application rather than a separate FastAPI backend to fit the 4-hour assessment timebox.
- **Scope cuts:** Explicitly excluded real-time WebSockets, comments, version history, and DOCX/PDF import in favor of strong core editing, persistence, `.txt`/`.md` import, and server-side access enforcement.
- **Security stance:** Enforced server-validated `sessions` in LibSQL with `HttpOnly` cookies rather than accepting client-supplied user IDs, and rejected binary/null-byte payloads on import.
- **Next manual verification steps (for candidate before submission):**
  - Run the app locally, test creating/renaming/formatting/reloading documents.
  - Test importing `.txt` and `.md` files and rejecting invalid files (`.docx`, `.pdf`, > 1 MB).
  - Test sharing, switching demo accounts between Maya Patel and David Kim, verifying Editor vs. Viewer enforcement, and revoking access.
  - Deploy to Vercel with Turso environment variables and verify the live URL before recording the walkthrough video.
