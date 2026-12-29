# CRMS SaaS architecture

**Status: architecture proposal plus a small runnable scaffold.** The Next.js shells, NestJS health
endpoint, worker process shell, shared package boundaries, and local configuration exist. Business
domains, authentication, tenant resolution, RLS policies, and the production schema are planned,
not implemented. See [implementation status](docs/development/IMPLEMENTATION_STATUS.md).

## 1. Project overview

CRMS SaaS is a greenfield, multi-tenant Commercial Revenue Management System. One product codebase
serves multiple companies, with company-specific settings, branding, workflows, and entitlements.
The implementation is a modular monolith with separately deployable web apps, API, and worker.

## 2. Business objectives

- Preserve the existing Leads Management Portal's business capabilities through planned SaaS
  domains and configuration.
- Onboard multiple companies without customer-specific code forks.
- Isolate business data, authorization, settings, and files by tenant.
- Keep financial and issued-document history reliable and auditable.
- Let a company customize presentation and workflows without bypassing security or validation.

## 3. Existing portal functional reference

The supplied brief identifies leads, introductions, quotations, proforma invoices, tax invoices,
payments, credit notes, e-invoices, e-way bills, delivery challans, order tracking, warranty,
marketing, communications, global search, reporting, and user permissions.

The requested leadsmgmt.zip, ezerx_website.sql, product blueprint, UI/UX specification, detailed
database design, PostgreSQL draft, and ER diagram were not present in the workspace or matched
Desktop search. Detailed legacy workflows, calculations, validations, permissions, and table
relationships have therefore not been inspected. The feature map records only what the brief
names; it does not claim source-level parity analysis.

## 4. Mandatory functional parity

Every identified legacy capability remains in the product scope unless the product owner approves
a change. Technical parity is not required: domain boundaries and data models may be redesigned.
Changes to business behavior require explicit review and must update
[FEATURE_PARITY.md](docs/product/FEATURE_PARITY.md).

## 5. Architecture principles

- One tenant-aware product and a modular monolith; no per-customer codebases or initial
  microservices.
- API is the authorization and business-rule boundary; frontends never connect to PostgreSQL.
- Tenant identity is server-verified and applied in every tenant-owned data path.
- Platform operations and tenant business operations have separate authorization.
- Financial values use exact decimal arithmetic, and issued documents retain immutable history.
- Customization is validated data, not executable tenant code.
- Distinguish planned architecture from implemented code in documentation and reviews.

## 6. Technology stack

| Area                 | Foundation                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| Runtime and packages | Node.js 26.13.1 LTS, pnpm 12.24.0, TypeScript strict mode                                                     |
| Monorepo             | pnpm workspaces and Turborepo                                                                                 |
| Frontend             | Next.js App Router, React, Tailwind CSS, Radix UI, CSS variables                                              |
| Forms and state      | React Hook Form and Zod for forms; TanStack Query for server state; Zustand only when needed                  |
| API                  | NestJS REST API, OpenAPI, runtime validation, structured logs                                                 |
| Data                 | Supabase-hosted PostgreSQL, pg driver, ordered SQL migrations, UUID identifiers, JSONB for validated metadata |
| Async work           | Redis and BullMQ, separate worker process                                                                     |
| Files                | Private S3-compatible object storage                                                                          |
| Quality              | ESLint, Prettier, Vitest, Jest where a CommonJS integration requires it, Playwright                           |
| Local services       | None required by current shells; no local database, Redis, or object-storage services                         |

The selected managed PostgreSQL target is Supabase project `dsrkpowffwtmfcwelkwa`. Docker and Compose
are future-only references; do not run them or `supabase start`. Current apps do not initiate
database, Redis, or object-storage connections. CLI account linking is pending authentication.

The source brief's selected stack is implemented only where listed in the current implementation
status. Dependency manifests declare compatible version ranges; pnpm-lock.yaml is the resolved
installation record when dependency installation succeeds. Node and pnpm versions are pinned in
.nvmrc and package.json. Node LTS guidance is documented by the [Node.js release schedule](https://nodejs.org/en/about/previous-releases),
and the selected framework lines are described by [Next.js support policy](https://nextjs.org/support-policy),
[Next.js 16.2](https://nextjs.org/blog/next-16-2), and the [NestJS migration guide](https://docs.nestjs.com/migration-guide).

## 7. Monorepo architecture

The root separates Next.js applications under `frontend/` from Node.js services under `backend/`.
Frontend apps call the versioned API; the API and worker use shared database foundations. Shared
packages remain at the root and must have a clear owner.

```mermaid
flowchart LR
  subgraph frontend
    W[Public website]
    X[Tenant workspace]
    A[Platform admin]
  end
  subgraph backend
    API[Central NestJS API]
    JOB[Background worker]
  end
  subgraph packages
    C[Contracts and validation]
    UI[UI and design tokens]
    DB[PostgreSQL package]
    UTIL[Types and utilities]
  end
  W --> API
  X --> API
  A --> API
  API --> C
  API --> DB
  JOB --> DB
  X --> UI
  W --> UI
  A --> UI
  API --> UTIL
  JOB --> UTIL
```

## 8. Application responsibilities

- frontend/website: public product content, pricing, registration, and onboarding entry points.
- frontend/workspace: company administrators and employees; tenant business modules and settings. Company users raise platform tickets from the sidebar help center at `/support`. Leads raise tenant complaints at `/raise-complaint/:slug` with a required lead ID; company users resolve those complaints at `/complaints`.
- frontend/admin: SaaS operator functions for tenant lifecycle, plans, subscriptions, support, and
  platform operations. It does not directly access tenant business data.
- backend/api: the central REST boundary for authentication, authorization, business use cases, and
  persistence.
- backend/worker: background emails, document generation, imports, exports, reminders, and automation.

```mermaid
flowchart TB
  Browser[Browser]
  Browser --> Website[frontend/website]
  Browser --> Workspace[frontend/workspace]
  Browser --> Admin[frontend/admin]
  Website -->|REST API| API[backend/api]
  Workspace -->|REST API| API
  Admin -->|Restricted platform API| API
  API --> DB[(PostgreSQL)]
  API --> Queue[(Redis and BullMQ)]
  Queue --> Worker[backend/worker]
  Worker --> DB
  Worker --> Storage[(Private object storage)]
```

## 9. Frontend architecture

Each Next.js app under `frontend/` uses App Router. Server Components are the default; Client
Components are for required interaction. The workspace uses route groups for authentication,
onboarding, and authenticated workspace layouts once those flows are implemented. Feature code
belongs under `frontend/workspace/src/features/<domain>`; the route layer composes it.

The shared shell is a future composition boundary for sidebar, header, workspace selection, search,
notifications, profile, breadcrumbs, responsive behavior, loading and empty states. Navigation
may reflect configuration and entitlements, but it never grants access. Use design tokens rather
than business-component colors. The current shell is intentionally smaller than this proposal.
The workspace signs tenant administrators in through the API. The API verifies a scrypt password
hash stored on `platform.tenant_admins` and issues opaque session tokens. The admin app uses
platform operator authentication. Frontend session gates remain presentation only; authorization
is enforced by the API.
Route-group folders remain structural only.

## 10. Backend architecture

NestJS hosts one modular API under `backend/api`. Controllers translate HTTP input/output.
Application services own use cases. Domain persistence stays behind its owning module's public
interface. Avoid generic repositories, cycles, and direct access to another domain's private data
logic.

Proposed module groups:

- Platform: authentication, identity, tenants, onboarding, domains, plans, subscriptions,
  entitlements, platform billing, usage, operator administration, support, platform audit.
- Business: organization, legal entities, branches, departments, memberships, roles, permissions,
  teams, CRM, customers, contacts, products, commercial documents, payments, tax, currencies,
  fulfillment, compliance, warranty, files, communications, marketing, reports, notifications,
  audit, integrations.
- Customization: workspace settings, module configuration, custom fields, layouts, pipelines,
  stages, approvals, automation, document templates, dashboards.

```mermaid
flowchart LR
  HTTP[Versioned REST controllers] --> APP[Application use cases]
  APP --> AUTH[Identity and authorization]
  APP --> PLATFORM[Platform domains]
  APP --> BUSINESS[Business domains]
  APP --> CUSTOM[Customization domains]
  PLATFORM --> DB[(Database interfaces)]
  BUSINESS --> DB
  CUSTOM --> DB
  APP --> EVENTS[Outbox and job contracts]
  EVENTS --> QUEUE[Redis and BullMQ]
  API_AUDIT[Audit policy] -.cross-cutting.-> APP
```

## 11. Database architecture

The intended database is one PostgreSQL database with platform and app schemas. Platform tables
hold shared identity, tenant lifecycle, plans, and subscriptions. App tables hold tenant-owned
commercial and operational data. No database-per-tenant default is planned.

The supplied brief reports a 87-table baseline in the draft and 18 platform plus 69 application
tables in the detailed design, despite the two sources not being available here. Those counts and
the physical model have not been independently verified. Treat both as reference assumptions until
the actual files are reviewed. The current migration creates only the app schema after the
migration runner bootstraps platform; no business schema is production-ready.

```mermaid
flowchart TB
  PG[(PostgreSQL database)]
  PG --> PLATFORM[platform schema]
  PG --> APP[app schema]
  PLATFORM --> ID[Identity and memberships]
  PLATFORM --> SUB[Tenants, plans, subscriptions, entitlements]
  PLATFORM --> AUDITP[Platform audit and support]
  APP --> ORG[Organization and access]
  APP --> CUSTOM[Customization and workflows]
  APP --> CRM[CRM and catalogue]
  APP --> DOCS[Commercial documents and finance]
  APP --> OPS[Fulfillment and compliance]
  APP --> MSG[Files, communication, marketing]
  APP --> REPORT[Reporting and integrations]
```

Use UUIDs, tenant-scoped foreign keys, explicit constraints, exact financial types, reviewed
indexes, and JSONB only for validated configuration or historical snapshots. Keep migrations
versioned SQL. Never execute the reference draft against an existing database.

## 12. Multi-tenant architecture

Every tenant-owned record carries tenant ownership directly or through a tenant-scoped parent.
The server resolves tenant identity from trusted domain mapping, authenticated identity, and
verified membership. Client-provided tenant IDs are selectors at most; they are never proof.

Set verified tenant context transaction-locally on the same checked-out connection as tenant
queries. Use composite tenant-aware foreign keys and RLS on tenant tables. Runtime roles must not
own protected tables and must not have BYPASSRLS. Platform tables have their own policies. Cache
keys, jobs, object keys, exports, and search indexes include tenant identity.

```mermaid
sequenceDiagram
  participant U as User
  participant FE as Workspace frontend
  participant API as API
  participant ID as Identity and membership
  participant DB as PostgreSQL
  U->>FE: Open selected company
  FE->>API: Request with authenticated session
  API->>ID: Verify identity, domain mapping, and membership
  ID-->>API: Verified tenant and permissions
  API->>DB: Begin transaction and set tenant context locally
  API->>DB: Query tenant rows under RLS
  DB-->>API: Rows visible to verified tenant
  API-->>FE: Authorized response
```

```mermaid
flowchart LR
  Request[Request and verified session] --> Resolve[Resolve domain and membership]
  Resolve --> Context[Set tenant context in transaction]
  Context --> SQL[Use tenant-scoped keys and predicates]
  SQL --> RLS[PostgreSQL RLS policy]
  RLS --> Rows[(Only matching tenant rows)]
  Context --> Cache[Cache key includes tenant]
  Context --> Job[Job payload includes tenant]
  Context --> File[Private object path includes tenant]
  Resolve -->|No membership or ambiguous tenant| Deny[Reject request]
```

## 13. Authentication and tenant identification

Authentication establishes a global user identity. Tenant selection resolves a verified
membership and company-specific context. A custom domain must map to an active tenant through
server-controlled configuration. Registration does not grant broad operator privileges.

```mermaid
flowchart LR
  Applicant[Company applicant] --> Website[Public registration]
  Website --> API[Registration API]
  API --> Verify[Verify user and company details]
  Verify --> Create[Create pending tenant and initial membership]
  Create --> Onboard[Collect organization, locale, and domain settings]
  Onboard --> Plan[Select plan and resolve entitlements]
  Plan --> Review{Approval required?}
  Review -->|Yes| Operator[Authorized platform review]
  Review -->|No| Activate[Activate tenant]
  Operator --> Activate
  Activate --> Workspace[Open tenant workspace]
```

## 14. Roles and permissions

Users have global identity and company memberships. Roles and permissions are company-scoped and
checked by the API on every protected use case. Platform operator privileges are separate. Support
access is explicit, limited, and audited. Hiding a button or route is not authorization.

## 15. Subscription and entitlements

Plans define available modules and limits. Tenant subscriptions determine current entitlements.
The API enforces entitlements on each use case; frontends may use them only to present relevant
navigation and notices. Platform subscription billing is a distinct ledger and workflow from
tenant customer payments.

## 16. Customization architecture

Store validated tenant configuration for logo, colors, fonts, density, navigation labels,
visibility, fields, forms, pipeline stages, approvals, templates, numbering, emails, dashboards,
locale, timezone, and currency. Resolve configuration with safe defaults and publish it to the
client as data/CSS variables. Customization cannot bypass permissions, mandatory validations, or
financial controls. Never accept tenant executable JavaScript, unsafe HTML, or arbitrary SQL.

```mermaid
flowchart LR
  Admin[Authorized tenant admin] --> Form[Validated customization form]
  Form --> API[API schema and permission checks]
  API --> Config[(Tenant configuration)]
  Config --> Resolve[Resolve defaults plus tenant settings]
  Resolve --> Tokens[CSS variables and UI configuration]
  Resolve --> Workflow[Validated stage and approval config]
  Resolve --> Docs[Document template and numbering settings]
  Tokens --> UI[Workspace UI]
  Workflow --> Business[Business use cases]
  Business --> Rules[Authorization and mandatory rules remain enforced]
```

## 17. API design and versioning

Use REST endpoints under /api/v1 for business APIs, with stable contracts, explicit validation,
consistent pagination, and documented errors. The API currently registers schema-based validation
and Swagger at /api/docs; its document contains only implemented routes. `GET /health` reports
process liveness only. Super Admin System Health reads `GET /api/v1/platform/status`, which probes
the live APIs, PostgreSQL, Auth, storage, email, billing, and usage jobs. Super Admin Backup &
Recovery reads `GET /api/v1/platform/backups` for live recovery scopes and logical backup jobs.
Do not let frontends connect directly to PostgreSQL.

## 18. Commercial document architecture

The proposed model uses a shared commercial_documents aggregate for introductions, quotations,
proforma invoices, tax invoices, and credit notes, with document items, taxes, links, revisions,
and payments. Frontend modules remain independent. Document transitions, numbering, tax behavior,
and snapshots must be confirmed against the unavailable design and legacy references before
implementation.

```mermaid
flowchart LR
  Lead[Lead] --> Qualify[Qualify and assign]
  Qualify --> Customer[Create or link customer and contact]
  Customer --> Intro[Introduction]
  Intro --> Quote[Quotation and approval]
  Quote --> Proforma[Proforma invoice when required]
  Proforma --> Order[Order confirmation]
  Quote --> Order
  Order --> Invoice[Tax invoice]
  Invoice --> Credit[Credit note for an approved adjustment]
```

## 19. Payment and financial integrity

Use exact decimal arithmetic and explicit currency/scale rules. Persist amounts as PostgreSQL
numeric with documented precision; never calculate financial totals with binary floating point.
Use transactions, idempotency keys, immutable issued-document snapshots, auditable adjustments, and
reconciliation rules. Platform subscription payments remain separate from tenant commercial
payments.

```mermaid
flowchart LR
  Invoice[Issued invoice] --> Receivable[Open receivable]
  Payment[Payment recorded or received] --> Reconcile[Reconcile and validate]
  Reconcile --> Allocate[Allocate to invoice]
  Allocate --> Balance[Update balance and receipt history]
  Order[Confirmed order] --> Fulfill[Prepare fulfillment]
  Fulfill --> Challan[Delivery challan]
  Challan --> Shipment[Shipment and tracking]
  Shipment --> Delivered[Delivery status]
  Delivered --> Warranty[Warranty coverage or claim when applicable]
```

## 20. Workflow and automation

Represent tenant-specific stages, approvals, and automation as validated configuration with
versioning and audit history. Execute workflows in the API or worker through controlled,
permission-aware use cases. Configuration is not executable code and cannot skip required
business checks.

## 21. File storage and document management

Keep objects private. Keys include tenant and resource identity, while database metadata carries
owner, classification, checksum, and access policy. Authorize before generating short-lived
downloads. Validate file type, size, and content at upload boundaries; scan where deployment
infrastructure supports it.

## 22. Background job architecture

The API publishes validated, idempotent job messages through BullMQ when Redis is approved. Worker
handlers establish tenant context before reading tenant data, use tenant-scoped object paths, and
record retry and failure state. Avoid sensitive fields in job logs. Usage storage collection
currently uses Supabase job rows because BullMQ requires Redis and Redis is not part of the
current local setup. The worker claims those jobs and remasures every company every 45 minutes IST.

```mermaid
flowchart LR
  API[API use case] --> Outbox[(Transactional outbox)]
  Outbox --> Dispatcher[Queue dispatcher]
  Dispatcher --> Redis[(Redis and BullMQ)]
  Redis --> Worker[Worker process]
  Worker --> Validate[Validate type and tenant context]
  Validate --> Handle[Idempotent job handler]
  Handle --> DB[(Tenant-scoped database)]
  Handle --> S3[(Private object storage)]
  Handle --> Retry[Retry and dead-letter policy]
```

## 23. Reporting and analytics

Authorize reports at the API and scope every query by verified tenant and permission. Large or
long-running exports use background jobs and private storage. Report snapshots must identify
generation time, filters, tenant, and data version as appropriate. Do not expose cross-tenant
aggregation by default.

## 24. Security architecture

Use least privilege, secure session handling, validated inputs, centralized authorization,
tenant-aware RLS, private storage, and redacted structured logging. Secrets belong in approved
secret stores. Runtime database roles are separate from migrations. Support access and platform
actions are auditable. Security details are in [SECURITY.md](SECURITY.md).

## 25. Error handling and logging

Nest exception filters map known validation, authorization, conflict, and not-found failures to
consistent HTTP responses. Do not return stack traces or database details. Logs include request
correlation and safe domain identifiers while excluding credentials, tokens, and sensitive
customer content. Unexpected failures remain observable without being disclosed to clients.

## 26. Environment configuration

Local variable names and safe development values are listed in .env.example. The root .env is
ignored by Git and loaded by root dev and database commands. Production values must come from
deployment secret management. Do not connect this scaffold to an existing production database.

## 27. Development and testing

Use pnpm and Turbo from the repository root. Unit tests cover domain rules; API integration tests
cover authorization and persistence; PostgreSQL tests cover RLS and tenant isolation; Playwright
covers end-to-end user journeys. Add deterministic financial fixtures. The present test only
checks the API health controller. Database-dependent and browser suites are not present yet.

## 28. Deployment architecture

Deploy website, workspace, admin, API, and worker as separate application processes from one
monorepo. Use the selected Supabase-hosted PostgreSQL project as the initial managed database
target, with Redis and private object storage added when approved features require them. Run reviewed
migrations as a separate deployment role/job. This project has no deployment scripts or production
secret configuration yet.

## 29. Scalability approach

Start with horizontal API and worker scaling around one PostgreSQL database, bounded connection
pools, indexed tenant queries, queue backpressure, and cache keys that include tenant identity.
Measure real workloads before partitioning or introducing additional services.

## 30. Future extensibility

Keep API contracts versioned, domain interfaces explicit, customization schemas versioned, and
document revisions immutable. Add integrations through scoped adapters and audited credentials.
Only split a process or domain when measured deployment or scaling needs justify the boundary.

## 31. Architecture decisions and restrictions

- ADR-001 records the pnpm/Turbo monorepo decision.
- ADR-002 records the modular monolith decision.
- ADR-003 records the shared multi-tenant PostgreSQL decision.
- Do not introduce Kubernetes, Kafka, per-company codebases, or microservices in this foundation.
- Do not import legacy production data or execute an unreviewed schema draft.

## 32. Current implementation status

Implemented: workspace configuration, three minimal Next.js shells, one Nest health endpoint,
schema-validation pipe and Swagger setup plus a focused unit test, a worker process shell, shared
design tokens and button, small contracts/types packages, PostgreSQL pool, local-only-default SQL
migration runner, empty seed runner, pinned Supabase CLI, and local CLI config. The selected Supabase
project is documented but CLI linking is pending account authentication. No current app connects to
PostgreSQL, Redis, or object storage.

Not implemented: product modules, production authentication, verified tenant resolution,
authorization enforcement, RLS policies, business schema, subscription billing, workflow engine,
document generation, actual queue handlers, S3 client, structured application logging, deployment,
and source-document parity analysis.

## 33. Source document references

Requested project references: leadsmgmt.zip; ezerx_website.sql;
CRMS_SaaS_Product_and_Architecture_Blueprint_v1.5.pdf;
CRMS_SaaS_UI_UX_Design_Specification_v1.1.pdf; CRMS_SaaS_Database_Design.pdf;
CRMS_SaaS_PostgreSQL_Draft.sql; and CRMS_SaaS_ER_Diagram_Atlas.pdf. None were available in the
workspace during this foundation task. Add and review them before finalizing the physical model or
claiming detailed legacy workflow parity.

Framework references: [Node.js releases](https://nodejs.org/en/about/previous-releases),
[Next.js support policy](https://nextjs.org/support-policy),
[NestJS version compatibility](https://docs.nestjs.com/faq/versions), and
[pnpm installation and compatibility](https://pnpm.io/installation).
