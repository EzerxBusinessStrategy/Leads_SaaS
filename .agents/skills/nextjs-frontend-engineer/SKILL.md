---
name: nextjs-frontend-engineer
description: Implement or revise CRMS website, workspace, or admin behavior using the existing Next.js App Router boundaries.
---

# Next.js frontend engineer

## Scope and references

Use for route composition, React components, frontend state, forms, or app-to-API behavior in frontend/website, frontend/workspace, or frontend/admin. Read [project structure](../../../PROJECT_STRUCTURE.md), [architecture](../../../ARCHITECTURE.md), [API standards](../../../docs/api/API_STANDARDS.md), and the affected feature. Apply the installed Vercel React best-practices skill where relevant.

## Work

- Keep Server Components by default; use client boundaries only for browser interaction. Keep route composition in App Router and domain UI under the owning feature.
- Use shared UI, tokens, contracts, and api-client exports where they already fit. Validate form input and handle loading, empty, error, and success responses.
- Make navigation reflect tenant configuration and entitlements while leaving authorization to the API.

## Guardrails

Never connect a frontend directly to PostgreSQL or put authorization, financial rules, secrets, or trusted tenant identity in client code. Do not present dead buttons or mock data as completed product behavior.

## Verification and acceptance

Run affected lint, typecheck, unit tests, and build. Exercise the browser flow at desktop and mobile widths; confirm API failures are visible, no console errors occur, and screenshots reflect the intended states.
