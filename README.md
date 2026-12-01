# CRMS SaaS

Greenfield monorepo foundation for a configurable, multi-tenant Commercial Revenue Management
System. The existing EzeRx Leads Management Portal is a functional parity reference; it is not a
code, data, or database dependency of this project.

## Technology

- Node.js 26 LTS, pnpm workspaces, and Turborepo.
- Next.js App Router applications for the public website, tenant workspace, and platform admin.
- NestJS REST API and a separate Node.js worker process.
- PostgreSQL through the pg driver is the data layer, with the selected hosted database target in
  Supabase project `dsrkpowffwtmfcwelkwa`. Current app shells do not connect yet; Redis/BullMQ remain
  future integrations.
- Tailwind CSS, shadcn/ui-compatible shared components, Radix UI primitives, design tokens, Zod
  contracts, TypeScript strict mode, and Vitest.

## Prerequisites

- Node.js 26.13.1 (the repository accepts Node 24.18 or later in the 24.x line for local setup).
- pnpm 12.24.0. Corepack can activate the pinned project version.

## Local setup

```powershell
corepack pnpm install
New-Item -ItemType Directory -Force node_modules/.bin | Out-Null
corepack enable pnpm --install-directory node_modules/.bin
corepack pnpm dev
```

Open the public site at http://localhost:3000, tenant workspace at http://localhost:3001, platform
admin shell at http://localhost:3002, and API health endpoint at http://localhost:4000/health.

These shells do not require or connect to PostgreSQL, Redis, or object storage. The selected
Supabase project is documented in local setup; CLI account linking is pending authentication.
Runtime credentials belong in ignored local `.env` only when a feature uses the database. The root
Compose file is retained as a future-only reference and is not part of the current setup; do not
run Docker, `supabase start`, or Compose.

## Commands

```powershell
corepack pnpm dev
corepack pnpm build
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm format
corepack pnpm format:check
```

Database commands require an approved feature and a reviewed migration plan. The CLI commands
below do not run automatically during application startup:

```powershell
corepack pnpm db:migrate
corepack pnpm db:seed
```

The migration command targets localhost by default. Remote execution requires the explicit
ALLOW_REMOTE_DB_MIGRATIONS=true environment flag and reviewed SQL; Supabase CLI operations must
also target the intended project explicitly. The development seed command
accepts ordered SQL files in packages/database/seeds/dev; the directory is currently empty because
the business schema and safe seed records have not been approved. Remote seed targets are blocked
unless ALLOW_REMOTE_DB_SEEDS=true is explicitly set after review.

## Applications and packages

| Path                                                | Responsibility                                                          |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| frontend/website                                    | Public product information, pricing, registration, and onboarding shell |
| frontend/workspace                                  | Tenant company and employee workspace shell                             |
| frontend/admin                                      | SaaS operator console shell                                             |
| backend/api                                         | Central NestJS REST API and health endpoint                             |
| backend/worker                                      | Separate background process shell                                       |
| packages/database                                   | PostgreSQL pool, SQL migration runner, and development seed runner      |
| packages/ui and packages/design-system              | Shared primitives and CSS design tokens                                 |
| packages/contracts and packages/validation          | Shared API and input schemas                                            |
| packages/api-client, packages/types, packages/utils | Shared client, types, and small utilities                               |
| packages/config and packages/eslint-config          | Shared project conventions                                              |

See [ARCHITECTURE.md](ARCHITECTURE.md), [AGENTS.md](AGENTS.md), and
[PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) before adding product behavior. The current
implementation status is in [docs/development/IMPLEMENTATION_STATUS.md](docs/development/IMPLEMENTATION_STATUS.md).
