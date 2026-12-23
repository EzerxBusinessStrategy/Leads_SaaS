# Engineering instructions

## Project understanding

- Read ARCHITECTURE.md and the relevant docs before changing code; use the available approved
  product and database references when they are added.
- This is an independent greenfield project. Preserve functional parity with the existing portal;
  do not copy its source, production data, secrets, uploads, or database.
- Follow the documented app/package boundaries. Treat diagrams and planned modules as proposals
  until code and tests implement them.

## Repository skill routing

Consult [SKILLS_CATALOG.md](docs/development/SKILLS_CATALOG.md) and load only the skill files needed
for the task. Choose one primary skill for the main work and add a cross-cutting skill only when
its concern is in scope; do not load all 36 by default. Examples:

- Architecture or boundaries: saas-solution-architect, monorepo-architect, multi-tenant-architect,
  or configuration-engine-architect.
- Product scope or legacy behavior: enterprise-product-engineer or legacy-feature-parity; add the
  relevant domain skill for CRM, documents, finance, fulfillment, subscriptions, or templates.
- Frontend: choose enterprise-uiux-design-director, design-system-engineer,
  nextjs-frontend-engineer, enterprise-data-interface-designer, or
  responsive-accessibility-engineer; use frontend-visual-qa when visual approval is needed.
- API: choose nestjs-backend-architect, rest-api-engineer,
  authentication-authorization-engineer, backend-business-logic-engineer,
  background-job-engineer, or integration-engineer.
- PostgreSQL: choose postgresql-database-architect, database-migration-engineer,
  postgresql-tenant-isolation, database-performance-engineer, database-integrity-reviewer, or
  legacy-data-migration-specialist.
- Cross-cutting: select application-security-auditor, automated-testing-engineer,
  code-quality-reviewer, application-performance-engineer,
  devops-infrastructure-engineer, or observability-reliability-engineer only when the task needs it.

Read the selected SKILL.md files under .agents/skills. These skills add task-specific guidance;
root AGENTS.md and approved project documents remain authoritative. If a referenced product, schema,
or legacy source is unavailable, record that evidence gap instead of inferring its contents.

## Development discipline

- Inspect existing callers and behavior before editing; keep each change within the requested scope.
- Avoid unrelated refactors, duplicated business rules, unexplained dependencies, and placeholder
  implementations presented as complete features.
- Keep TypeScript strict, prefer inferred and specific types, and do not introduce any.
- Use shared packages for genuinely shared contracts, tokens, and UI; keep business ownership in
  the domain that owns it.

## Frontend

- Use App Router and feature-first organization; default to Server Components.
- Use shared CSS tokens and tenant configuration for appearance. Do not hardcode tenant branding
  in business components.
- Keep layouts responsive and keyboard accessible. Use the shared UI package before adding a
  duplicate control.
- Frontend visibility is not authorization. Keep permissions, entitlements, and sensitive
  calculations on the API.

## Local services

- Current development requires Node.js and pnpm only. Do not use Docker or Compose, and do not run
  `supabase start`. The approved managed PostgreSQL target is Supabase project
  `dsrkpowffwtmfcwelkwa`; current app shells do not initiate database connections.
- The Supabase CLI is pinned in the workspace for hosted project linking and database tooling. Use
  explicit `--remote=<project-ref>` for hosted database commands. Never pass `--yes` or run a
  remote migration without explicit user authorization and a reviewed migration plan.

## Backend and API

- Keep a modular monolith with explicit domain interfaces. Controllers handle HTTP; use cases own
  business rules and persistence boundaries.
- Validate all external input at runtime. Resolve company identity from trusted server-side
  authentication and verified membership; never trust client-supplied tenant IDs, roles, or claims.
- Apply authorization and subscription entitlements on the backend, independently of navigation.
- Use transactions for coupled financial and operational updates. Maintain consistent versioned
  REST routes, response shapes, errors, and structured, redacted logs.

## Database and tenant safety

- Maintain numbered SQL table references in `backend/database/` with every application
  table creation, rename, or retirement in the same change. Preserve existing reference numbers,
  distinguish migration availability from verified deployment, and keep references separate from
  executable migrations.
- PostgreSQL is the system of record. Every schema change belongs in a reviewed, version-controlled
  SQL migration; do not edit schema state manually or run destructive SQL automatically.
- Never alter production data or run a remote migration without explicit authorization and a
  reviewed migration plan. The local migration runner blocks remote hosts unless explicitly
  enabled.
- Scope tenant-owned rows with tenant_id, tenant-aware foreign keys, and Row-Level Security.
  Establish verified tenant context transaction-locally on the same connection as the query.
- Runtime roles must not own protected tables or have BYPASSRLS. Keep runtime and migration roles
  separate. Do not disable RLS to work around a defect.
- Use exact decimal arithmetic for money. Preserve issued-document history and snapshots.
- Keep platform subscription billing separate from tenant customer payments.

## Security and SaaS behavior

- Do not commit credentials or log secrets, tokens, financial details, or unnecessary personal data.
- Do not expose tenant files through permanent public URLs or allow arbitrary executable
  customization code, unsafe HTML, or unrestricted SQL.
- Do not create tenant-specific code forks or hardcode EzeRx behavior, branding, prices, numbering,
  products, or workflows.
- Audit support access. Super Admin status alone does not grant access to tenant business records.

## Validation and completion

- Add focused tests for changed behavior, including cross-tenant negative cases and deterministic
  financial fixtures where relevant.
- Run relevant lint, typecheck, build, and tests before calling implementation complete. Report
  exactly which checks passed, failed, or could not run.
- Update the primary documentation when architecture or behavior changes; record material choices
  as ADRs and state assumptions and limits.
- In the completion summary list files, design choices, validation results, open issues, and next
  work. Never describe planned functionality as implemented.

## Multi-agent coordination

- The primary Codex session is the default coordinator. Delegate substantial work only when it
  benefits from independent expertise or review; select the smallest relevant set of roles from
  [AGENT_CATALOG.md](docs/development/AGENT_CATALOG.md).
- Read the selected repository skill files and applicable AGENTS.md instructions before assigning
  work. Assign one active writer per file or bounded path, list dependencies, and agree on API,
  database, and UI contracts before dependent implementation.
- Parallelize only independent work. Keep reviewers independent from implementers where practical,
  follow [AGENT_ORCHESTRATION.md](docs/development/AGENT_ORCHESTRATION.md), and respect the six
  spawned-agent concurrency cap. Do not recursively spawn orchestrators or use every role by
  default.
- Require the applicable security, database integrity, functional, financial, subscription, and
  visual review gates. Report evidence and exact validation outcomes; label failed, blocked, and
  unexecuted checks, and leave critical unresolved defects incomplete.
