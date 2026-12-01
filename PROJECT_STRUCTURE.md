# Repository structure

This tree separates deployable applications from shared code. Feature directories marked
structural are empty by design; they locate future work without pretending business screens or
services exist.

```text
frontend/
  website/
    src/app/                 Public Next.js App Router shell
    src/features/            Marketing and registration boundaries
  workspace/
    src/app/                 Tenant Next.js App Router shell
    src/features/            Tenant business feature roots (structural)
  admin/
    src/app/                 Operator Next.js App Router shell
backend/
  api/
    src/                      NestJS REST API and health endpoint
    domains/                  Platform, business, and customization boundaries (structural)
  worker/
    src/                      Separate Node.js process shell
packages/
  database/                   pg pool, SQL migrations, seeds, and future tenant context
  ui/                          Shared React primitives
  design-system/               CSS variables and tenant theme tokens
  api-client/                  Typed API calls shared by frontends
  contracts/                   Shared API payload schemas
  validation/                  Shared external-input schemas
  types/                       Shared cross-domain types
  utils/                       Small dependency-free utilities
  config/                      Shared project constants and configuration
  eslint-config/               Shared flat ESLint configuration
  typescript-config/            Shared TypeScript configuration package boundary
docs/
  product/                     Product parity and module catalog
  architecture/                Tenant, authorization, and customization
  database/                    Physical model, review, and migration rules
  ui-ux/                       Design tokens and interaction standards
  api/                         HTTP contract standards
  development/                 Setup, working rules, and implementation status
  decisions/                   Architecture decision records
infra/                          Future infrastructure references; not part of local setup
scripts/                        Repository maintenance scripts
tests/                          Cross-application and end-to-end test boundary
```

## Application responsibilities

- `frontend/website` contains public product, pricing, registration, and onboarding routes.
- `frontend/workspace` contains company administration and employee business workflows. Feature
  folders own components, hooks, schemas, types, and API adapters as they are implemented.
- `frontend/admin` contains SaaS operator functions. It is a separate app and its role does not
  imply access to tenant business rows.
- `backend/api` is the sole application boundary for business authorization and database access.
- `backend/worker` owns asynchronous processing. Job payloads and storage paths must carry tenant
  identity.

## Shared package responsibilities

- database owns PostgreSQL connection setup, SQL migrations, seeds, transaction helpers, tenant
  context, and persistence foundations. It is not a generic cross-domain repository.
- ui owns reusable accessible controls. design-system owns theme tokens and configuration rules.
- contracts describes API payloads shared across processes; validation validates untrusted input.
- api-client calls the API and validates its responses. It does not implement business rules.
- types and utils contain only stable cross-domain primitives. config and the tooling packages
  hold shared project configuration.

## Backend domain organization

Place Nest modules under backend/api/domains with distinct platform, business, and customization
areas. Each implemented domain owns its controllers, application services, validation, persistence
operations, tests, and public interfaces. Do not create empty classes for proposed tables.

## Frontend feature organization

Place tenant UI in frontend/workspace/src/features/<domain>. Keep route composition in App Router,
shared controls in packages/ui, and API calls in packages/api-client. Create a client component
only when browser interaction requires it.

## Database organization

Place ordered SQL migrations under packages/database/migrations and development-only, repeatable
seed SQL under packages/database/seeds/dev. Keep reference drafts under
packages/database/reference only after the user-provided sources are available. Do not put
production data or secrets in the repository.

## Adding code

Choose a file by ownership: UI behavior in the owning app feature; HTTP transport in a controller;
business decisions in the owning domain service; SQL access in that domain's persistence boundary;
shared behavior only in a package when at least two real callers need it. Update this map when
stable project structure changes.
