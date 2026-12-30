# Submission — DraftSpace

## Deliverables

- Source code (excluding `node_modules`, `.next`, `.env*`, and local `*.db` files)
- [`README.md`](./README.md) — Setup, environment variables, database seeding, tests, and deployment instructions
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — System design, database schema, authorization matrix, and scope cuts
- [`AI_WORKFLOW.md`](./AI_WORKFLOW.md) — How AI tools were used and what remains human-verified
- [`WALKTHROUGH_URL.txt`](./WALKTHROUGH_URL.txt) — Placeholder for walkthrough video link
- [`.env.example`](./.env.example) — Required environment variable template

## Feature Completion Status

| Feature | Status | Notes |
| --- | --- | --- |
| Create, rename, edit, delete documents | Implemented | Persisted in LibSQL as Tiptap JSON |
| Rich-text formatting (Bold, Italic, Underline, H1–H3, Lists, Undo/Redo) | Implemented | Powered by Tiptap |
| Debounced auto-save with failure handling | Implemented | Shows Saving / Saved / Save failed + Retry |
| `.txt` and `.md` file import (max 1 MB) | Implemented | Client + server validation |
| Seeded demo users & server-validated sessions | Implemented | `HttpOnly` cookie backed by `sessions` table |
| Share documents by email (Viewer / Editor) | Implemented | Owner-only sharing & revocation |
| My Documents / Shared with Me / All Documents + Search | Implemented | Filtered server-side |
| Export to `.md` / `.txt` | Implemented | Optional bonus feature |
| Automated tests (Vitest) | Implemented | Authorization, persistence, sessions, import |
| Live deployment URL | Deployed | https://draftspace-omega.vercel.app/login |
| Walkthrough video URL | Completed | https://drive.google.com/file/d/1VBthXAbi2MIvC6gD44Ba4-8ZNZ528gyT/view?usp=drive_link |

## Demo Accounts

- **Maya Patel** — `maya.patel@draftspace.demo` (Product Lead)
- **David Kim** — `david.kim@draftspace.demo` (Staff Engineer)

## Reviewer Instructions

1. Sign in as **Maya Patel** on `/login`.
2. Open **Q4 Product Roadmap** (shared with David as Editor), or create/import a new document.
3. Click **Share**, choose **Viewer** or **Editor** for **David Kim**, and switch accounts using the top-right account switcher.
4. Confirm that **Viewer** documents show a read-only banner and reject edits on the backend, while **Editor** documents allow editing but hide/reject sharing controls.
5. Switch back to Maya and revoke access to confirm David immediately loses access.

## Verified Links

- **Live Deployment:** https://draftspace-omega.vercel.app/login
- **GitHub Repository:** https://github.com/niharika0323/draftspace
- **Google Drive Folder:** https://drive.google.com/drive/folders/1EERSUaz03Wx_1rG8jp3WKHmbFO0BdBYV
- **Screenshots Folder:** https://drive.google.com/drive/folders/1e_XVz7SfbsnFbNIqLP58tG6AW-f29zCM?usp=drive_link
- **Walkthrough Video:** https://drive.google.com/file/d/1VBthXAbi2MIvC6gD44Ba4-8ZNZ528gyT/view?usp=drive_link
