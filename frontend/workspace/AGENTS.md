# Workspace-specific instructions

- Put business UI and feature state under src/features/<domain>; keep App Router files focused on
  route composition and layouts.
- Treat tenant selection as a request to resolve membership, not proof of tenant access.
- Use shared design tokens and accessible controls from packages/ui. Do not hardcode company
  branding or present planned module navigation as authorized functionality.
- Call the API through packages/api-client; never connect to PostgreSQL or perform authorization in
  the browser.
- Use React Query for server state and add Zustand only when real cross-route client state needs it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
