# Development guidelines

Use the smallest complete change that preserves product behavior and architectural boundaries.
Read root AGENTS.md and ARCHITECTURE.md, then inspect the affected app, callers, docs, and tests.

## Placement

- Route composition belongs in the owning Next.js app.
- Feature-specific UI, schemas, and hooks belong in that app's feature directory.
- HTTP transport belongs in Nest controllers; business decisions belong in domain use cases.
- PostgreSQL access belongs to the owning backend domain through packages/database foundations.
- Shared packages require real shared consumers and a stable responsibility.

## Changes

- Validate untrusted input and use typed shared contracts where more than one app consumes them.
- Keep authorization and financial logic out of browser code.
- Include tenant context across database work, queue jobs, caching, search, exports, and files.
- Use transactions for coupled updates and exact decimal arithmetic for money.
- Update the owning docs and parity state. Record architectural choices in ADRs.

## Completion

Run relevant formatting, lint, typecheck, build, unit, integration, and browser checks as appropriate.
Report unrun checks and runtime limitations. A typecheck or build does not prove cross-tenant
isolation or end-to-end business behavior.
