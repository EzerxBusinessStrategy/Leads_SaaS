# Local setup

## Requirements

- Node.js 26.13.1 and pnpm 12.24.0. The package engine accepts Node.js 24.18 through 26.x.

## Windows PowerShell

```powershell
corepack pnpm install
New-Item -ItemType Directory -Force node_modules/.bin | Out-Null
corepack enable pnpm --install-directory node_modules/.bin
corepack pnpm dev
```

The apps listen on ports 3000, 3001, 3002, and 4000. The API health check is /health. The minimal
apps do not require or connect to PostgreSQL, Redis, or object storage. The selected managed
PostgreSQL target is Supabase project `dsrkpowffwtmfcwelkwa`; runtime database access is not yet
implemented.

## Supabase project connection

The workspace pins the Supabase CLI and includes local CLI configuration for this repository. To
link the checkout after authenticating the CLI, run:

```powershell
corepack pnpm exec supabase login
corepack pnpm exec supabase link dsrkpowffwtmfcwelkwa
```

CLI authentication is required before linking; `supabase login` prompts for a Supabase personal
access token. Enter it only in your local terminal, never in chat or a tracked file. Keep database
passwords and connection strings in the ignored local `.env`; `.env.example` contains no
credentials. The app shells remain disconnected until a feature explicitly uses the PostgreSQL
package. Do not run `supabase start`, Docker, or Compose; this project uses the hosted database
target.

Database migration and seed commands are reserved for future database work. Run them only when the
task requires a provisioned database and a reviewed migration plan. The current foundation migration
does not create business tables. The migration runner rejects non-local hosts unless
ALLOW_REMOTE_DB_MIGRATIONS=true is set; do not use that flag without explicit remote-change approval.
The seed runner currently has no seed files. Remote seed targets are blocked unless
ALLOW_REMOTE_DB_SEEDS=true is set after review.

## Troubleshooting

- Confirm Node and package-manager versions with node --version and corepack pnpm --version.
- If a port is occupied, identify the owning process before changing configured ports.
- The current app shells do not depend on a database, Redis, or object storage service.
- If dependency installation fails because the package registry is unavailable, retry from a
  network-enabled developer environment; do not hand-edit a partial lockfile.
- Recreate the repository-local Corepack shim after running pnpm install again; pnpm may replace
  node_modules/.bin during linking.
