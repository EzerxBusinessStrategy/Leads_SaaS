# Repository development skills

The repository skills in .agents/skills provide focused guidance for CRMS work. Use the activation
conditions below to choose a small set for each task. Start with one primary skill and add a
cross-cutting skill only when needed; do not load the full set for routine changes. Root AGENTS.md
and the linked project documents remain authoritative.

The detailed product blueprint, UI/UX specification, legacy archive, SQL draft, ER diagram, and
detailed schema reference were unavailable during foundation setup. Skills preserve these gaps:
the 87-table baseline is provisional, and no skill treats the proposed model or named legacy
capabilities as fully verified behavior.

## Architecture and product engineering

| Skill                                                                                          | Purpose and activation                                                          | Responsibilities                                                                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [saas-solution-architect](../../.agents/skills/saas-solution-architect/SKILL.md)               | Major system boundaries, cross-app flows, or durable architecture decisions     | Trace owners, dependencies, trust boundaries, tradeoffs, and unresolved assumptions  |
| [multi-tenant-architect](../../.agents/skills/multi-tenant-architect/SKILL.md)                 | Tenant identity, access, tenant-scoped data, queues, files, or caches           | Carry verified tenant context through all data surfaces and define isolation tests   |
| [monorepo-architect](../../.agents/skills/monorepo-architect/SKILL.md)                         | Workspace layout, package boundaries, dependency graph, pnpm, or Turbo          | Preserve ownership, acyclic imports, lockfile, and task graph                        |
| [enterprise-product-engineer](../../.agents/skills/enterprise-product-engineer/SKILL.md)       | Deliver a complete product capability across user, API, and data boundaries     | Define actor journeys, states, permissions, errors, and completion evidence          |
| [legacy-feature-parity](../../.agents/skills/legacy-feature-parity/SKILL.md)                   | Port or change behavior known from the existing Leads Management Portal         | Map evidence to redesigned workflows and distinguish unknowns from parity            |
| [configuration-engine-architect](../../.agents/skills/configuration-engine-architect/SKILL.md) | Tenant modules, fields, branding, workflow, approval, or template configuration | Version and validate safe tenant-owned configuration without changing security rules |

## UI/UX and frontend engineering

| Skill                                                                                                  | Purpose and activation                                                           | Responsibilities                                                                        |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [enterprise-uiux-design-director](../../.agents/skills/enterprise-uiux-design-director/SKILL.md)       | New end-to-end journey, workspace shell, or high-level interface review          | Set task-based hierarchy, enterprise density, states, and interaction intent            |
| [design-system-engineer](../../.agents/skills/design-system-engineer/SKILL.md)                         | Shared tokens, primitives, component contracts, or tenant themes                 | Maintain accessible shared APIs and safe, validated theme behavior                      |
| [nextjs-frontend-engineer](../../.agents/skills/nextjs-frontend-engineer/SKILL.md)                     | Next.js routes, React state, forms, or API-backed screens                        | Keep App Router and feature ownership, handle real API states, and verify app behavior  |
| [enterprise-data-interface-designer](../../.agents/skills/enterprise-data-interface-designer/SKILL.md) | Data tables, search, filters, dashboards, record details, or business forms      | Optimize information retrieval, data density, responsive actions, and authorized fields |
| [responsive-accessibility-engineer](../../.agents/skills/responsive-accessibility-engineer/SKILL.md)   | Responsive behavior, keyboard interaction, semantics, focus, contrast, or motion | Verify accessible use and task-critical content across viewport sizes                   |
| [frontend-visual-qa](../../.agents/skills/frontend-visual-qa/SKILL.md)                                 | Visual approval after UI, theme, responsive, or shared component changes         | Inspect actual browser screenshots, states, console, overflow, and diffs                |

## Backend and API engineering

| Skill                                                                                                        | Purpose and activation                                                      | Responsibilities                                                                             |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [nestjs-backend-architect](../../.agents/skills/nestjs-backend-architect/SKILL.md)                           | Nest module ownership, provider boundaries, or cross-domain design          | Keep modular monolith boundaries and inward business dependencies                            |
| [rest-api-engineer](../../.agents/skills/rest-api-engineer/SKILL.md)                                         | REST routes, validation, contracts, pagination, errors, or OpenAPI          | Keep runtime contracts stable, validated, authorized, and documented from implemented routes |
| [authentication-authorization-engineer](../../.agents/skills/authentication-authorization-engineer/SKILL.md) | Identity, session, membership, permission, support, or entitlement behavior | Enforce server-side identity and deny-by-default tenant access                               |
| [backend-business-logic-engineer](../../.agents/skills/backend-business-logic-engineer/SKILL.md)             | Domain use cases, invariants, state transitions, or transactions            | Keep rules in the owning domain and prove success, failure, rollback, and retry behavior     |
| [background-job-engineer](../../.agents/skills/background-job-engineer/SKILL.md)                             | BullMQ payloads, outbox dispatch, workers, retries, or schedules            | Validate idempotent tenant-scoped work and make failure recovery observable                  |
| [integration-engineer](../../.agents/skills/integration-engineer/SKILL.md)                                   | Provider APIs, webhooks, credentials, or tenant synchronization             | Scope consent and credentials; verify signatures, retries, and reconciliation                |

## PostgreSQL and database engineering

| Skill                                                                                              | Purpose and activation                                                            | Responsibilities                                                              |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [postgresql-database-architect](../../.agents/skills/postgresql-database-architect/SKILL.md)       | Schema ownership, relational model, constraints, data types, or index design      | Model normalized integrity with explicit tenant ownership and source evidence |
| [database-migration-engineer](../../.agents/skills/database-migration-engineer/SKILL.md)           | Versioned SQL changes, backfills, or migration runner behavior                    | Assess locks and data preservation; validate on disposable local databases    |
| [postgresql-tenant-isolation](../../.agents/skills/postgresql-tenant-isolation/SKILL.md)           | RLS, transaction-local tenant context, runtime roles, or isolation tests          | Prove fail-closed access using the actual runtime database role               |
| [database-performance-engineer](../../.agents/skills/database-performance-engineer/SKILL.md)       | Reproducible slow queries, pool pressure, or database resource issues             | Profile representative tenant workloads before optimizing                     |
| [database-integrity-reviewer](../../.agents/skills/database-integrity-reviewer/SKILL.md)           | Review relationships, financial integrity, lifecycle data, or persistence changes | Trace invariants to constraints, transaction boundaries, and tests            |
| [legacy-data-migration-specialist](../../.agents/skills/legacy-data-migration-specialist/SKILL.md) | Map or import approved legacy data into the SaaS model                            | Rehearse repeatable transformations and reconcile rows and business totals    |

## Business logic and SaaS functionality

| Skill                                                                                        | Purpose and activation                                                 | Responsibilities                                                             |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [crm-domain-specialist](../../.agents/skills/crm-domain-specialist/SKILL.md)                 | Leads, customers, contacts, pipelines, assignments, or activities      | Define evidenced CRM lifecycles and tenant-configurable stages               |
| [commercial-document-engineer](../../.agents/skills/commercial-document-engineer/SKILL.md)   | Quotations, invoices, credit notes, numbering, revisions, or approvals | Preserve transitions, immutable issued snapshots, and correction history     |
| [finance-tax-engineer](../../.agents/skills/finance-tax-engineer/SKILL.md)                   | Money, currency, tax, payments, allocations, or reconciliation         | Use exact arithmetic and deterministic, source-backed calculation rules      |
| [fulfillment-workflow-engineer](../../.agents/skills/fulfillment-workflow-engineer/SKILL.md) | Orders, delivery challans, shipping, tracking, or warranty             | Model evidence-backed states, exceptions, and idempotent updates             |
| [saas-subscription-engineer](../../.agents/skills/saas-subscription-engineer/SKILL.md)       | Platform plans, subscription state, usage, billing, or entitlements    | Enforce versioned entitlements separately from tenant sales and finance      |
| [document-template-engineer](../../.agents/skills/document-template-engineer/SKILL.md)       | Branded quotations/invoices, template editing, or PDF generation       | Safely version tenant templates and preserve issued-document reproducibility |

## Testing, security, and operations

| Skill                                                                                                  | Purpose and activation                                             | Responsibilities                                                               |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| [application-security-auditor](../../.agents/skills/application-security-auditor/SKILL.md)             | Requested threat model or trust-boundary security review           | Trace exploitable paths and report evidence-based findings                     |
| [automated-testing-engineer](../../.agents/skills/automated-testing-engineer/SKILL.md)                 | Test design, missing coverage, flaky tests, or validation planning | Select meaningful test layers and cover denial, isolation, and financial edges |
| [code-quality-reviewer](../../.agents/skills/code-quality-reviewer/SKILL.md)                           | Review a focused code or pull-request diff                         | Trace callers and contracts; prioritize correctness and scoped findings        |
| [application-performance-engineer](../../.agents/skills/application-performance-engineer/SKILL.md)     | Measured browser, API, database, or worker performance issue       | Profile before changing code and compare repeatable measurements               |
| [devops-infrastructure-engineer](../../.agents/skills/devops-infrastructure-engineer/SKILL.md)         | CI, packaging, environment, or deployment infrastructure          | Keep the current Node/pnpm setup reproducible; service connections are future-only |
| [observability-reliability-engineer](../../.agents/skills/observability-reliability-engineer/SKILL.md) | Health signals, logs, metrics, traces, SLOs, or recovery design    | Tie safe signals to operator actions and verify dependency failures            |

## Shared quality checks

Choose only checks relevant to the change. A UI change usually needs browser and accessibility
inspection; a tenant data path needs cross-tenant integration checks; a financial rule needs exact
calculation fixtures; a migration needs disposable-database rehearsal; operational changes need
configuration and health verification. Report commands and runtime checks actually completed.
