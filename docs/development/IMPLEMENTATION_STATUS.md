# Implementation status

Status reflects files in this repository as of 2026-12-08.

## Implemented foundation

- pnpm workspace and Turborepo root configuration.
- Minimal Next.js App Router shells for website, workspace, and platform admin.
- NestJS API shell with GET /health, schema-validation pipe, Swagger at /api/docs, and one focused
  unit test.
- Separate Node.js worker shell; it does not yet consume jobs.
- Shared Radix-based UI button, shadcn/ui-compatible package config, design tokens, Zod schemas,
  API health client, types, utilities, and config.
- PostgreSQL pg pool, ordered SQL migration runner, localhost-by-default migration guard, and
  development seed runner.
- Supabase CLI pinned at 3.4.0 and local CLI configuration initialized. The selected hosted project
  is `dsrkpowffwtmfcwelkwa`; CLI account authentication and project linking are pending. No hosted
  schema or data was changed. The application shells still do not connect to PostgreSQL.
- Future-only Compose definitions for PostgreSQL, Redis, and optional object storage; they are not
  part of local setup and current apps do not connect to these services.
- Root architecture, engineering, product, database, API, UI, and local-development docs.
- Tenant workspace frontend preview for admin and employee demo sign-in, creating users with module
  visibility assignments, and tenant-scoped Theme & Branding settings. Appearance drafts can be
  previewed and published in the browser; saved configuration syncs between tabs in the same
  browser profile, while uploaded assets remain in that browser's IndexedDB and are not server-backed.
- Organization name, email, region, and preview subdomain are stored per demo tenant and reflected
  in the workspace; name is shared with branding, and changes synchronize between browser tabs.
- Super Admin demo module assignment for each tenant, including module-level and individual sidebar
  page grants. The matching workspace demo reads these grants from host-shared browser cookies and
  refreshes them while open; this is presentation state, not production authorization.

## Not implemented

Production authentication, tenant verification, authorization, RLS policies, business modules,
approved business schema, subscription billing, workflow engine, financial document operations,
S3 client, queue handlers, structured production logging, production observability, deployment,
and detailed legacy parity analysis. Workspace user/module visibility and organization appearance
are browser demo state; frontend visibility does not authenticate users or secure routes against
browser manipulation, and it does not synchronize across devices or browser profiles.

## Source materials

The brief named seven legacy/product/database source files. None were available in the workspace
or matched Desktop search. See [SCHEMA_REVIEW.md](../database/SCHEMA_REVIEW.md) and
[FEATURE_PARITY.md](../product/FEATURE_PARITY.md) for resulting limits.

## Validation

Dependency install completed with pnpm 12.24.0; pnpm-lock.yaml was generated and passed pnpm's
supply-chain policy check. Only esbuild's build script was approved; the telemetry and optional
native-addon scripts remain denied.

- Prettier format check passed.
- Root lint passed across 13 workspace projects.
- Root TypeScript checks passed across 13 workspace projects.
- Root unit tests passed: one API health-controller test and one shared class-merging test.
- Root build passed for all three Next.js apps, the NestJS API, worker, and database package.
- Local API probe returned { status: "ok", service: "api" }. Swagger JSON was served at
  /api/docs-json and documented /health.
- Container services, database migrations/seeds, browser end-to-end tests, and source-document
  analysis were not run. Container services are outside the current workflow and reference files
  were not found.

The host initially had Node 24.18.0 and npm 11.16.0. Root scripts use Corepack with a repository
local pnpm shim because Turbo could not resolve the package-manager binary from direct Corepack
invocation on this Windows environment.
